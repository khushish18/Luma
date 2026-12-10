import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  OUTBOX_SCHEMA_VERSION,
  OUTBOX_KEY_PREFIX,
  MAX_PENDING_SESSIONS,
  getOutboxStorageKey,
  enqueuePendingSession,
  getPendingSessions,
  removePendingSession,
  updatePendingSession,
  getPendingSessionCount,
  clearPendingSessions
} from '../src/engine/sessionOutbox';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    _store: store
  };
}

function makeSession(overrides = {}) {
  return {
    sessionId: 'sess_1',
    gameId: 'quickTap',
    score: 950,
    correctResponses: 9,
    incorrectResponses: 1,
    accuracy: 90,
    averageReactionTime: 410,
    duration: 35,
    difficultyLevel: 1,
    nextRecommendedLevel: 2,
    completedAt: '2026-12-10T03:00:00.000Z',
    completionStatus: 'completed',
    ...overrides
  };
}

describe('Phase 2A — Persistent Session Outbox Storage (sessionOutbox.js)', () => {
  let memoryStorage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    globalThis.localStorage = memoryStorage;
  });

  afterEach(() => {
    delete globalThis.localStorage;
  });

  it('1. enqueues valid completed sessions under UID-scoped key, strips PII/secrets, and retrieves them', () => {
    const uid = 'fb_uid_alice';
    const res = enqueuePendingSession(
      uid,
      makeSession({
        email: 'alice@example.com',
        displayName: 'Alice',
        password: 'secret-password',
        token: 'jwt_token_123',
        apiKey: 'AIzaSyFakeKey'
      }),
      { adaptiveApplied: true, targetLevel: 2 }
    );

    expect(res.ok).toBe(true);
    expect(res.action).toBe('enqueued');
    expect(res.count).toBe(1);
    expect(getOutboxStorageKey(uid)).toBe(`${OUTBOX_KEY_PREFIX}${uid}`);

    const rawJson = memoryStorage.getItem(`${OUTBOX_KEY_PREFIX}${uid}`);
    expect(rawJson).toBeTruthy();
    expect(rawJson).not.toContain('alice@example.com');
    expect(rawJson).not.toContain('secret-password');
    expect(rawJson).not.toContain('jwt_token_123');
    expect(rawJson).not.toContain('AIzaSyFakeKey');
    expect(rawJson).not.toContain('"displayName"');

    const loaded = getPendingSessions(uid);
    expect(loaded.ok).toBe(true);
    expect(loaded.sessions).toHaveLength(1);
    expect(loaded.sessions[0]).toMatchObject({
      schemaVersion: OUTBOX_SCHEMA_VERSION,
      uid,
      sessionId: 'sess_1',
      status: 'pending',
      sessionSynced: false,
      levelSynced: false,
      adaptiveApplied: true,
      targetLevel: 2
    });
    expect(getPendingSessionCount(uid)).toEqual({ ok: true, count: 1 });
  });

  it('2. strictly isolates pending sessions per UID and keeps Demo Mode accounts separate', () => {
    enqueuePendingSession('fb_uid_a', makeSession({ sessionId: 'sess_a1' }));
    enqueuePendingSession('fb_uid_b', makeSession({ sessionId: 'sess_b1', gameId: 'calmMaze' }));

    // Spy on storage reads to ensure querying uid_a never reads uid_b key or Demo key
    const readKeys = [];
    const origGetItem = memoryStorage.getItem.bind(memoryStorage);
    memoryStorage.getItem = (k) => {
      readKeys.push(k);
      return origGetItem(k);
    };

    const aRes = getPendingSessions('fb_uid_a');
    expect(aRes.sessions).toHaveLength(1);
    expect(aRes.sessions[0].sessionId).toBe('sess_a1');
    expect(readKeys).toEqual(['luma_outbox_v1_fb_uid_a']);

    // Demo/guest UIDs cannot mix into Firebase cloud outbox
    const demoRes = enqueuePendingSession('guest_123', makeSession({ sessionId: 'sess_g1' }));
    expect(demoRes.ok).toBe(false);
    expect(demoRes.code).toBe('outbox/demo-user');
    expect(memoryStorage.getItem('focusnest_sessions_guest_123')).toBeNull();
  });

  it('3. prevents duplicate sessionId entries by updating existing record in place', () => {
    const uid = 'fb_uid_dup';
    const first = enqueuePendingSession(uid, makeSession({ sessionId: 'sess_dup', accuracy: 85 }));
    expect(first.action).toBe('enqueued');
    expect(first.count).toBe(1);

    const second = enqueuePendingSession(
      uid,
      makeSession({ sessionId: 'sess_dup', accuracy: 92 }),
      { attempts: 1, lastErrorCode: 'unavailable' }
    );
    expect(second.ok).toBe(true);
    expect(second.action).toBe('updated');
    expect(second.count).toBe(1);

    const loaded = getPendingSessions(uid);
    expect(loaded.sessions).toHaveLength(1);
    expect(loaded.sessions[0].payload.accuracy).toBe(92);
    expect(loaded.sessions[0].attempts).toBe(1);
  });

  it('4. preserves FIFO ordering using completion timestamps regardless of enqueue order', () => {
    const uid = 'fb_uid_fifo';
    enqueuePendingSession(
      uid,
      makeSession({ sessionId: 'sess_3rd', completedAt: '2026-12-10T03:03:00.000Z' })
    );
    enqueuePendingSession(
      uid,
      makeSession({ sessionId: 'sess_1st', completedAt: '2026-12-10T03:01:00.000Z' })
    );
    enqueuePendingSession(
      uid,
      makeSession({ sessionId: 'sess_2nd', completedAt: '2026-12-10T03:02:00.000Z' })
    );

    const loaded = getPendingSessions(uid);
    expect(loaded.sessions.map((s) => s.sessionId)).toEqual([
      'sess_1st',
      'sess_2nd',
      'sess_3rd'
    ]);
  });

  it('5. removes a single pending session without disturbing remaining records', () => {
    const uid = 'fb_uid_remove';
    enqueuePendingSession(uid, makeSession({ sessionId: 'sess_1', completedAt: '2026-12-10T03:01:00.000Z' }));
    enqueuePendingSession(uid, makeSession({ sessionId: 'sess_2', completedAt: '2026-12-10T03:02:00.000Z' }));

    const rem = removePendingSession(uid, 'sess_1');
    expect(rem).toEqual({ ok: true, removed: true, count: 1 });

    const remaining = getPendingSessions(uid);
    expect(remaining.sessions.map((s) => s.sessionId)).toEqual(['sess_2']);

    // Removing the last record cleans up the storage key
    const remLast = removePendingSession(uid, 'sess_2');
    expect(remLast).toEqual({ ok: true, removed: true, count: 0 });
    expect(memoryStorage.getItem(getOutboxStorageKey(uid))).toBeNull();
  });

  it('6. updates sessionSynced and levelSynced independently without corrupting payload', () => {
    const uid = 'fb_uid_update';
    enqueuePendingSession(uid, makeSession({ sessionId: 'sess_upd' }), {
      adaptiveApplied: true,
      targetLevel: 2
    });

    const step1 = updatePendingSession(uid, 'sess_upd', {
      sessionSynced: true,
      levelSynced: false,
      attempts: 1,
      lastErrorCode: 'unavailable',
      lastErrorMessage: 'Level sync pending'
    });
    expect(step1.ok).toBe(true);
    expect(step1.record.sessionSynced).toBe(true);
    expect(step1.record.levelSynced).toBe(false);

    const step2 = updatePendingSession(uid, 'sess_upd', {
      levelSynced: true,
      attempts: 2
    });
    expect(step2.ok).toBe(true);
    expect(step2.record.sessionSynced).toBe(true);
    expect(step2.record.levelSynced).toBe(true);
    expect(step2.record.attempts).toBe(2);

    // Reject UID reassignment
    const badUpdate = updatePendingSession(uid, 'sess_upd', { uid: 'fb_uid_other' });
    expect(badUpdate.ok).toBe(false);
    expect(badUpdate.code).toBe('outbox/uid-mismatch');
  });

  it('7. rejects incomplete sessions and payloads missing required identifiers', () => {
    const uid = 'fb_uid_validate';
    const inc = enqueuePendingSession(
      uid,
      makeSession({ sessionId: 'sess_inc', completionStatus: 'incomplete' })
    );
    expect(inc.ok).toBe(false);
    expect(inc.code).toBe('outbox/incomplete-session');

    const noId = enqueuePendingSession(uid, makeSession({ sessionId: '' }));
    expect(noId.ok).toBe(false);
    expect(noId.code).toBe('outbox/missing-session-id');

    const noGame = enqueuePendingSession(uid, makeSession({ gameId: '' }));
    expect(noGame.ok).toBe(false);
    expect(noGame.code).toBe('outbox/missing-game-id');

    expect(getPendingSessionCount(uid).count).toBe(0);
  });

  it('8. rejects UID mismatches in payload or metadata', () => {
    const mismatchPayloadUid = enqueuePendingSession(
      'fb_uid_a',
      makeSession({ uid: 'fb_uid_b' })
    );
    expect(mismatchPayloadUid.ok).toBe(false);
    expect(mismatchPayloadUid.code).toBe('outbox/uid-mismatch');

    const mismatchUserId = enqueuePendingSession(
      'fb_uid_a',
      makeSession({ userId: 'fb_uid_b' })
    );
    expect(mismatchUserId.ok).toBe(false);
    expect(mismatchUserId.code).toBe('outbox/uid-mismatch');

    const mismatchMeta = enqueuePendingSession('fb_uid_a', makeSession(), { uid: 'fb_uid_b' });
    expect(mismatchMeta.ok).toBe(false);
    expect(mismatchMeta.code).toBe('outbox/uid-mismatch');
  });

  it('9. recovers gracefully from malformed JSON and filters corrupted or foreign records', () => {
    const uid = 'fb_uid_corrupt';
    const key = getOutboxStorageKey(uid);

    // Unparseable JSON
    memoryStorage.setItem(key, '{bad json');
    const broken = getPendingSessions(uid);
    expect(broken.ok).toBe(true);
    expect(broken.sessions).toEqual([]);
    expect(broken.recoveredFromCorruption).toBe(true);

    // Array containing valid entry mixed with corrupted, incomplete, and foreign-UID entries
    const validEntry = {
      schemaVersion: OUTBOX_SCHEMA_VERSION,
      uid,
      sessionId: 'sess_valid',
      status: 'pending',
      sessionSynced: false,
      levelSynced: false,
      targetLevel: 2,
      adaptiveApplied: true,
      attempts: 0,
      enqueuedAt: '2026-12-10T03:00:00.000Z',
      payload: makeSession({ sessionId: 'sess_valid', uid, userId: uid })
    };
    const foreignEntry = {
      ...validEntry,
      uid: 'fb_uid_stranger',
      sessionId: 'sess_foreign',
      payload: makeSession({ sessionId: 'sess_foreign', uid: 'fb_uid_stranger', userId: 'fb_uid_stranger' })
    };
    const incompleteEntry = {
      ...validEntry,
      sessionId: 'sess_bad_status',
      payload: makeSession({ sessionId: 'sess_bad_status', completionStatus: 'incomplete', uid, userId: uid })
    };

    memoryStorage.setItem(
      key,
      JSON.stringify(['corrupt_primitive', null, foreignEntry, incompleteEntry, validEntry])
    );

    const recovered = getPendingSessions(uid);
    expect(recovered.ok).toBe(true);
    expect(recovered.recoveredFromCorruption).toBe(true);
    expect(recovered.droppedCount).toBe(4);
    expect(recovered.sessions).toHaveLength(1);
    expect(recovered.sessions[0].sessionId).toBe('sess_valid');
  });

  it('10. handles unavailable localStorage cleanly without throwing or faking success', () => {
    delete globalThis.localStorage;

    const enq = enqueuePendingSession('fb_uid_a', makeSession());
    expect(enq.ok).toBe(false);
    expect(enq.code).toBe('outbox/storage-unavailable');

    const getRes = getPendingSessions('fb_uid_a');
    expect(getRes.ok).toBe(false);
    expect(getRes.code).toBe('outbox/storage-unavailable');
    expect(getRes.sessions).toEqual([]);

    expect(getPendingSessionCount('fb_uid_a').ok).toBe(false);
    expect(updatePendingSession('fb_uid_a', 'sess_1', { sessionSynced: true }).ok).toBe(false);
    expect(removePendingSession('fb_uid_a', 'sess_1').ok).toBe(false);
    expect(clearPendingSessions('fb_uid_a').ok).toBe(false);
  });

  it('11. surfaces QuotaExceededError explicitly without pretending write succeeded', () => {
    memoryStorage.setItem = () => {
      const err = new Error('Storage quota exceeded');
      err.name = 'QuotaExceededError';
      err.code = 22;
      throw err;
    };

    const res = enqueuePendingSession('fb_uid_quota', makeSession());
    expect(res.ok).toBe(false);
    expect(res.code).toBe('outbox/quota-exceeded');
    expect(getPendingSessionCount('fb_uid_quota').count).toBe(0);
  });

  it('12. enforces MAX_PENDING_SESSIONS (30) without silently evicting valid sessions', () => {
    const uid = 'fb_uid_limit';
    for (let i = 1; i <= MAX_PENDING_SESSIONS; i++) {
      const r = enqueuePendingSession(
        uid,
        makeSession({
          sessionId: `sess_${i}`,
          completedAt: `2026-12-10T03:${String(i).padStart(2, '0')}:00.000Z`
        })
      );
      expect(r.ok).toBe(true);
    }

    // 31st distinct session is rejected without evicting any of the 30 existing sessions
    const overflow = enqueuePendingSession(
      uid,
      makeSession({
        sessionId: 'sess_31',
        completedAt: '2026-12-10T04:00:00.000Z'
      })
    );
    expect(overflow.ok).toBe(false);
    expect(overflow.code).toBe('outbox/queue-full');

    const all = getPendingSessions(uid);
    expect(all.sessions).toHaveLength(MAX_PENDING_SESSIONS);
    expect(all.sessions[0].sessionId).toBe('sess_1');
    expect(all.sessions[29].sessionId).toBe('sess_30');

    // Updating an existing session at 30/30 still succeeds cleanly
    const updateExisting = enqueuePendingSession(
      uid,
      makeSession({ sessionId: 'sess_1', accuracy: 99, completedAt: '2026-12-10T03:01:00.000Z' })
    );
    expect(updateExisting.ok).toBe(true);
    expect(updateExisting.action).toBe('updated');
    expect(getPendingSessionCount(uid).count).toBe(MAX_PENDING_SESSIONS);
  });

  it('13. clears one UID outbox without affecting another UID', () => {
    enqueuePendingSession('fb_uid_one', makeSession({ sessionId: 'sess_one' }));
    enqueuePendingSession('fb_uid_two', makeSession({ sessionId: 'sess_two' }));

    const cleared = clearPendingSessions('fb_uid_one');
    expect(cleared).toEqual({ ok: true, cleared: true });

    expect(getPendingSessionCount('fb_uid_one').count).toBe(0);
    expect(getPendingSessions('fb_uid_two').sessions.map((s) => s.sessionId)).toEqual(['sess_two']);
  });

  it('14. strips averageReactionTime to null for non-reaction-time games (Focus Timer & Calm Maze) while preserving timed games', () => {
    const uid = 'fb_uid_rt_sanitize';
    enqueuePendingSession(
      uid,
      makeSession({
        sessionId: 'sess_maze_rt',
        gameId: 'calmMaze',
        averageReactionTime: 950,
        avgReactionTimeMs: 950
      })
    );
    enqueuePendingSession(
      uid,
      makeSession({
        sessionId: 'sess_focus_rt',
        gameId: 'focusTimer',
        averageReactionTime: 3048,
        avgReactionTimeMs: 3048
      })
    );
    enqueuePendingSession(
      uid,
      makeSession({
        sessionId: 'sess_tap_rt',
        gameId: 'quickTap',
        averageReactionTime: 390,
        avgReactionTimeMs: 390
      })
    );

    const list = getPendingSessions(uid).sessions;
    const maze = list.find((s) => s.sessionId === 'sess_maze_rt').payload;
    const focus = list.find((s) => s.sessionId === 'sess_focus_rt').payload;
    const tap = list.find((s) => s.sessionId === 'sess_tap_rt').payload;

    expect(maze.averageReactionTime).toBeNull();
    expect(maze.avgReactionTimeMs).toBe(0);
    expect(focus.averageReactionTime).toBeNull();
    expect(focus.avgReactionTimeMs).toBe(0);
    expect(tap.averageReactionTime).toBe(390);
    expect(tap.avgReactionTimeMs).toBe(390);
  });
});
