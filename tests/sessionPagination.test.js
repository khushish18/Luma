import { describe, it, expect, beforeEach, vi } from 'vitest';
import { computeChildProgress } from '../src/engine/childProgress';
import {
  computeCaregiverKpis,
  computeCaregiverGameAnalytics,
  computeWeeklyComparison,
  filterSessionsByDateRange
} from '../src/engine/caregiverAnalytics';
import { saveCompletedSessionFlow } from '../src/engine/sessionPersistence';

function createPaginatedMockFirestore({
  simulateMissingCompositeIndex = false,
  overlappingDuplicatePages = false,
  stallCursor = false,
  failOnPage = null
} = {}) {
  const docs = new Map();
  const queryLog = [];
  const authState = { currentUser: { uid: 'fb_paginated_child' } };

  const fakeAuth = {
    get currentUser() {
      return authState.currentUser;
    }
  };
  const fakeDb = { __type: 'mock-firestore' };

  const collection = (_db, ...segments) => ({ kind: 'collection', path: segments.join('/') });
  const doc = (_db, ...segments) => ({ kind: 'doc', path: segments.join('/'), id: segments[segments.length - 1] });
  const where = (field, op, value) => ({ type: 'where', field, op, value });
  const orderBy = (field, dir = 'asc') => ({ type: 'orderBy', field, dir });
  const limit = (count) => ({ type: 'limit', count });
  const startAfter = (cursor) => ({ type: 'startAfter', cursor });
  const query = (colRef, ...constraints) => ({ kind: 'query', colRef, constraints });

  const getDoc = async (ref) => {
    const data = docs.get(ref.path);
    return {
      id: ref.id,
      exists: () => data !== undefined,
      data: () => (data !== undefined ? structuredClone(data) : undefined)
    };
  };

  const setDoc = async (ref, data, options = {}) => {
    const prev = docs.get(ref.path) || {};
    docs.set(ref.path, options?.merge ? { ...prev, ...structuredClone(data) } : structuredClone(data));
  };

  let callNumber = 0;

  const getDocs = async (target) => {
    callNumber += 1;
    const colPath = target.kind === 'query' ? target.colRef.path : target.path;
    const constraints = target.kind === 'query' ? target.constraints : [];

    queryLog.push({
      callNumber,
      hasWhere: constraints.some((c) => c.type === 'where'),
      hasStartAfter: constraints.some((c) => c.type === 'startAfter'),
      limit: constraints.find((c) => c.type === 'limit')?.count ?? null
    });

    if (failOnPage && callNumber === failOnPage) {
      const err = new Error('Simulated page read failure');
      err.code = 'unavailable';
      throw err;
    }

    const hasWhere = constraints.some((c) => c.type === 'where');
    const hasOrderBy = constraints.some((c) => c.type === 'orderBy');
    if (simulateMissingCompositeIndex && hasWhere && hasOrderBy) {
      const err = new Error('The query requires an index.');
      err.code = 'failed-precondition';
      throw err;
    }

    const prefix = `${colPath}/`;
    let entries = [];
    for (const [docPath, data] of docs.entries()) {
      if (!docPath.startsWith(prefix)) continue;
      const rest = docPath.slice(prefix.length);
      if (rest.includes('/')) continue;
      entries.push({ id: rest, data: structuredClone(data) });
    }

    for (const c of constraints) {
      if (c.type === 'where' && c.op === '==') {
        entries = entries.filter((item) => item.data[c.field] === c.value);
      }
    }

    for (const c of constraints) {
      if (c.type === 'orderBy') {
        const dir = c.dir === 'desc' ? -1 : 1;
        entries.sort((a, b) => {
          const va = String(a.data[c.field] || '');
          const vb = String(b.data[c.field] || '');
          if (va !== vb) return va < vb ? -1 * dir : 1 * dir;
          return a.id < b.id ? -1 * dir : a.id > b.id ? 1 * dir : 0;
        });
      }
    }

    for (const c of constraints) {
      if (c.type === 'startAfter' && c.cursor?.id) {
        if (stallCursor) {
          // Intentionally keep returning from index 0 to test stalled-cursor loop guard
          break;
        }
        const idx = entries.findIndex((e) => e.id === c.cursor.id);
        if (idx >= 0) {
          const offset = overlappingDuplicatePages ? Math.max(0, idx) : idx + 1;
          entries = entries.slice(offset);
        }
      }
    }

    for (const c of constraints) {
      if (c.type === 'limit') {
        entries = entries.slice(0, c.count);
      }
    }

    const snapshots = entries.map((e) => ({
      id: e.id,
      exists: () => true,
      data: () => structuredClone(e.data)
    }));

    return {
      docs: snapshots,
      empty: snapshots.length === 0,
      size: snapshots.length,
      forEach: (cb) => snapshots.forEach(cb)
    };
  };

  return {
    docs,
    queryLog,
    authState,
    fakeAuth,
    fakeDb,
    firestoreFns: {
      collection,
      doc,
      getDoc,
      setDoc,
      getDocs,
      query,
      where,
      orderBy,
      limit,
      startAfter
    }
  };
}

function seedSessions(docsMap, uid, count, referenceDate = new Date('2026-12-10T12:00:00.000Z')) {
  const games = ['quickTap', 'goNoGo', 'patternSequence', 'memoryMatch', 'focusTimer', 'trailTracker', 'ruleSwitch', 'calmMaze'];
  for (let i = 0; i < count; i += 1) {
    // Spread backwards in 6-hour increments so oldest sessions sit well past the newest 100
    const ts = new Date(referenceDate.getTime() - i * 6 * 60 * 60 * 1000).toISOString();
    const sessionId = `sess_${String(count - i).padStart(4, '0')}`;
    const isOldestRareGame = i === count - 1;
    const gameId = isOldestRareGame ? 'calmMaze' : games[i % 7];
    const accuracy = i % 3 === 0 ? 95 : 80;
    const payload = {
      sessionId,
      userId: uid,
      uid,
      gameId,
      gameName: gameId,
      score: isOldestRareGame ? 9999 : 100 + i,
      correctResponses: 9,
      incorrectResponses: 1,
      accuracy,
      averageReactionTime: gameId === 'focusTimer' || gameId === 'calmMaze' ? null : 380,
      duration: 45,
      durationSeconds: 45,
      difficultyLevel: i === count - 1 ? 1 : 2,
      level: i === count - 1 ? 1 : 2,
      startedAt: ts,
      completedAt: ts,
      timestamp: ts,
      completionStatus: 'completed'
    };
    docsMap.set(`users/${uid}/sessions/${sessionId}`, payload);
  }
}

describe('P0 Fix — Cursor-Based Firestore Session Pagination (>100 Sessions)', () => {
  beforeEach(() => {
    vi.resetModules();
    globalThis.localStorage = {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {}
    };
  });

  async function loadCloudSessionService(mockEnv) {
    vi.doMock('../src/firebase/config', () => ({
      app: { name: '[DEFAULT]' },
      auth: mockEnv.fakeAuth,
      db: mockEnv.fakeDb,
      functions: null,
      isFirebaseConfigured: true,
      isDemoMode: false,
      firebaseInitError: null,
      hasValidFirebaseConfig: () => true
    }));
    vi.doMock('firebase/firestore', () => mockEnv.firestoreFns);
    const mod = await import('../src/firebase/sessions');
    return mod.SessionService;
  }

  it('1. fetches all 250 sessions across multiple cursor pages with zero duplicates and preserves chronological order', async () => {
    const uid = 'fb_paginated_child';
    const refDate = new Date('2026-12-10T12:00:00.000Z');
    const mockEnv = createPaginatedMockFirestore();
    seedSessions(mockEnv.docs, uid, 250, refDate);

    const SessionService = await loadCloudSessionService(mockEnv);
    const loaded = await SessionService.getUserSessions(uid);

    expect(loaded).toHaveLength(250);
    // Oldest session (#1 at index 0) and newest session (#250 at index 249) are both present
    expect(loaded[0].sessionId).toBe('sess_0001');
    expect(loaded[0].gameId).toBe('calmMaze');
    expect(loaded[249].sessionId).toBe('sess_0250');

    // No duplicates
    const uniqueIds = new Set(loaded.map((s) => s.sessionId));
    expect(uniqueIds.size).toBe(250);

    // Confirm pagination issued 3 pages (100, 100, 50)
    expect(mockEnv.queryLog).toHaveLength(3);
    expect(mockEnv.queryLog[0].hasStartAfter).toBe(false);
    expect(mockEnv.queryLog[1].hasStartAfter).toBe(true);
    expect(mockEnv.queryLog[2].hasStartAfter).toBe(true);

    // Lifetime progress, stars, all-8 achievement, and Caregiver All-time analytics see all 250 sessions
    const childProgress = computeChildProgress(loaded, refDate);
    expect(childProgress.totalSessions).toBe(250);
    expect(childProgress.uniqueGamesCount).toBe(8); // Includes oldest calmMaze at sess_0001
    expect(childProgress.badges.find((b) => b.id === 'studio_master').unlocked).toBe(true);
    expect(childProgress.badges.find((b) => b.id === 'activity_champion').unlocked).toBe(true);

    const allTimeKpis = computeCaregiverKpis(loaded, filterSessionsByDateRange(loaded, 'all', refDate), refDate);
    expect(allTimeKpis.totalSessions).toBe(250);
    expect(allTimeKpis.gamesExplored).toBe(8);

    const perGame = computeCaregiverGameAnalytics(loaded, () => 2);
    const calmMazeStats = perGame.find((g) => g.id === 'calmMaze');
    expect(calmMazeStats.completedSessions).toBe(1);
    expect(calmMazeStats.bestScore).toBe(9999);

    // Date-filtered (7d) analytics and weekly comparisons remain exact across local calendar days
    const last7d = filterSessionsByDateRange(loaded, '7d', refDate);
    const weekly = computeWeeklyComparison(loaded, refDate);
    expect(last7d.length).toBeGreaterThan(20);
    expect(last7d.length).toBeLessThan(250);
    expect(weekly.currentWeekSessions).toBe(last7d.length);
  });

  it('2. bounds adaptive history reads (maxSessions=10) via saveCompletedSessionFlow and handles Spark composite-index fallback across >100 docs', async () => {
    const uid = 'fb_paginated_child';
    const refDate = new Date('2026-12-10T12:00:00.000Z');
    const mockEnv = createPaginatedMockFirestore({ simulateMissingCompositeIndex: true });
    seedSessions(mockEnv.docs, uid, 130, refDate);

    const SessionService = await loadCloudSessionService(mockEnv);

    // Call 1: saveCompletedSessionFlow for quickTap fetches bounded maxSessions=10, falling back gracefully on missing index
    const res = await saveCompletedSessionFlow({
      uid,
      rawMetrics: {
        sessionId: 'sess_new_adaptive_1',
        gameId: 'quickTap',
        level: 2,
        score: 500,
        correctResponses: 10,
        incorrectResponses: 0,
        accuracy: 100,
        averageReactionTime: 330,
        duration: 30,
        completionStatus: 'completed'
      },
      currentLevel: 2,
      sessionService: SessionService
    });

    expect(res.saveStatus).toBe('saved');
    expect(res.priorSessions.length).toBeLessThanOrEqual(10);
    expect(res.priorSessions.every((s) => s.gameId === 'quickTap')).toBe(true);

    // Call 2: Even when rare 'calmMaze' sits at position #130 (page 2 of fallback), bounded fetch paginates to find it
    const calmPrior = await SessionService.getUserSessions(uid, 'calmMaze', { maxSessions: 5, pageSize: 100 });
    expect(calmPrior).toHaveLength(1);
    expect(calmPrior[0].sessionId).toBe('sess_0001');
  });

  it('3. deduplicates overlapping pages, terminates on stalled cursors, handles empty/missing timestamps, and propagates errors', async () => {
    const uid = 'fb_paginated_child';

    // A) Empty collection terminates cleanly in 1 query
    const emptyEnv = createPaginatedMockFirestore();
    let SessionService = await loadCloudSessionService(emptyEnv);
    expect(await SessionService.getUserSessions(uid)).toEqual([]);
    expect(emptyEnv.queryLog).toHaveLength(1);

    // B) Overlapping duplicate pages still yield exact deduplicated set
    vi.resetModules();
    const dupEnv = createPaginatedMockFirestore({ overlappingDuplicatePages: true });
    seedSessions(dupEnv.docs, uid, 120);
    SessionService = await loadCloudSessionService(dupEnv);
    const deduped = await SessionService.getUserSessions(uid, null, { pageSize: 50 });
    expect(deduped).toHaveLength(120);
    expect(new Set(deduped.map((s) => s.sessionId)).size).toBe(120);

    // C) Missing timestamps on legacy doc sort safely without NaN errors
    vi.resetModules();
    const missingTsEnv = createPaginatedMockFirestore();
    missingTsEnv.docs.set(`users/${uid}/sessions/sess_no_ts`, {
      sessionId: 'sess_no_ts',
      userId: uid,
      gameId: 'quickTap',
      accuracy: 90,
      score: 300,
      duration: 20,
      completionStatus: 'completed'
    });
    missingTsEnv.docs.set(`users/${uid}/sessions/sess_with_ts`, {
      sessionId: 'sess_with_ts',
      userId: uid,
      gameId: 'quickTap',
      accuracy: 95,
      score: 400,
      duration: 25,
      timestamp: '2026-12-10T10:00:00.000Z',
      completedAt: '2026-12-10T10:00:00.000Z',
      completionStatus: 'completed'
    });
    SessionService = await loadCloudSessionService(missingTsEnv);
    const legacyLoaded = await SessionService.getUserSessions(uid);
    expect(legacyLoaded).toHaveLength(2);

    // D) Stalled cursor terminates safely instead of looping infinitely
    vi.resetModules();
    const stallEnv = createPaginatedMockFirestore({ stallCursor: true });
    seedSessions(stallEnv.docs, uid, 150);
    SessionService = await loadCloudSessionService(stallEnv);
    const stalled = await SessionService.getUserSessions(uid, null, { pageSize: 50 });
    expect(stalled).toHaveLength(50);
    expect(stallEnv.queryLog.length).toBeLessThanOrEqual(2);

    // E) Read failure on page 2 throws friendly error instead of returning truncated page 1
    vi.resetModules();
    const errEnv = createPaginatedMockFirestore({ failOnPage: 2 });
    seedSessions(errEnv.docs, uid, 150);
    SessionService = await loadCloudSessionService(errEnv);
    await expect(SessionService.getUserSessions(uid, null, { pageSize: 100 })).rejects.toThrow(
      /unreachable|Unable to load saved sessions/i
    );

    // F) Unauthorized cross-UID paginated read is rejected
    await expect(SessionService.getUserSessions('other_user_uid')).rejects.toThrow(/Unauthorized/i);
  });
});
