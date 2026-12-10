import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  loadAuthenticatedOutbox,
  saveCompletedSessionFlow,
  retryCompletedSessionSave,
  retryQueuedOutboxEntry
} from '../src/engine/sessionPersistence';
import {
  getPendingSessions,
  getOutboxStorageKey
} from '../src/engine/sessionOutbox';
import { SessionSummaryModal } from '../src/components/SessionSummaryModal';
import { generateSessionSummary } from '../src/engine/summary';
import { computeChildProgress } from '../src/engine/childProgress';
import { SessionService } from '../src/firebase/sessions';
import { AuthProvider } from '../src/context/AuthContext';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
}

function setupBrowserGlobals() {
  globalThis.localStorage = createMemoryStorage();
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.document = {
    documentElement: {
      classList: {
        add: () => {},
        remove: () => {}
      }
    },
    getElementById: () => null,
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

function renderModal(props) {
  return renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(
        AccessibilityProvider,
        null,
        React.createElement(AudioProvider, null, React.createElement(SessionSummaryModal, props))
      )
    )
  );
}

describe('Phase 1 — Session Save Failure Recovery & Retry Flow', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  const baseRawMetrics = {
    sessionId: 'sess_recovery_1',
    gameId: 'quickTap',
    level: 1,
    score: 1200,
    correctResponses: 10,
    incorrectResponses: 0,
    accuracy: 100,
    averageReactionTime: 360,
    duration: 40,
    completionStatus: 'completed'
  };

  it('1. handles successful initial save cleanly and shows earned stars without retry warning', async () => {
    const uid = 'demo_recovery_ok';
    const syncedIds = new Set();

    const res = await saveCompletedSessionFlow({
      uid,
      rawMetrics: baseRawMetrics,
      gameTitle: 'Quick Tap',
      currentLevel: 1,
      cachedSessions: [],
      syncedSessionIds: syncedIds,
      sessionService: SessionService
    });

    expect(res.saveStatus).toBe('saved');
    expect(res.pendingPayload).toBeNull();
    expect(syncedIds.has('sess_recovery_1')).toBe(true);

    const savedList = await SessionService.getUserSessions(uid);
    expect(savedList).toHaveLength(1);
    expect(SessionService.getUserGameLevel(uid, 'quickTap')).toBe(2);

    const summary = generateSessionSummary(res.savedSession, res.priorSessions, res.adaptiveResult);
    const html = renderModal({
      isOpen: true,
      summary,
      levelChange: res.adaptiveResult.change,
      saveStatus: 'saved',
      onPlayAgain: () => {},
      onReturnHome: () => {}
    });

    expect(html).toContain('+3');
    expect(html).not.toContain('Session Not Saved Yet');
    expect(html).not.toContain('Retry Save');
  });

  it('2. detects failed initial save, preserves session payload, hides stars pill, and shows Retry Save UI', async () => {
    const uid = 'cloud_offline_user';
    const syncedIds = new Set();
    const setLevelSpy = vi.fn();

    const failingService = {
      getUserSessions: vi.fn().mockRejectedValue(new Error('offline')),
      saveSession: vi
        .fn()
        .mockRejectedValue(
          new Error('Cloud storage is currently unreachable. Please check your internet connection and retry.')
        ),
      setUserGameLevel: setLevelSpy
    };

    const cachedSameGame = [
      {
        sessionId: 'sess_prev_1',
        gameId: 'quickTap',
        accuracy: 92,
        completionStatus: 'completed'
      }
    ];

    const res = await saveCompletedSessionFlow({
      uid,
      rawMetrics: baseRawMetrics,
      gameTitle: 'Quick Tap',
      currentLevel: 1,
      cachedSessions: cachedSameGame,
      syncedSessionIds: syncedIds,
      sessionService: failingService
    });

    expect(res.saveStatus).toBe('failed');
    expect(res.savedSession).toBeNull();
    expect(res.pendingPayload).toMatchObject({
      sessionId: 'sess_recovery_1',
      gameId: 'quickTap',
      accuracy: 100
    });
    expect(res.priorSessions).toHaveLength(1);
    expect(syncedIds.has('sess_recovery_1')).toBe(false);
    expect(setLevelSpy).not.toHaveBeenCalled();

    const summary = generateSessionSummary(
      res.pendingPayload,
      res.priorSessions,
      res.adaptiveResult
    );
    const failedHtml = renderModal({
      isOpen: true,
      summary,
      levelChange: res.adaptiveResult.change,
      saveStatus: 'failed',
      saveError: res.saveError,
      isRetrying: false,
      onRetrySave: () => {},
      onPlayAgain: () => {},
      onReturnHome: () => {}
    });

    expect(failedHtml).toContain('Not Saved Yet');
    expect(failedHtml).toContain('Session Not Saved Yet');
    expect(failedHtml).toContain('Retry Save');
    expect(failedHtml).toContain('Adaptive Pace (Pending Save)');
    expect(failedHtml).not.toContain('+3');
  });

  it('3 & 4. supports failing retry followed by succeeding retry while keeping payload until synced', async () => {
    const uid = 'demo_retry_user';
    const syncedIds = new Set();

    // Simulate initial offline failure
    const offlineOnceService = {
      getUserSessions: vi.fn().mockResolvedValue([]),
      saveSession: vi
        .fn()
        .mockRejectedValueOnce(new Error('Network unavailable on initial save'))
        .mockRejectedValueOnce(new Error('Still offline during first retry'))
        .mockImplementation((userId, payload) => SessionService.saveSession(userId, payload)),
      setUserGameLevel: vi.fn((userId, gameId, lvl) =>
        SessionService.setUserGameLevel(userId, gameId, lvl)
      )
    };

    const initial = await saveCompletedSessionFlow({
      uid,
      rawMetrics: baseRawMetrics,
      gameTitle: 'Quick Tap',
      currentLevel: 1,
      cachedSessions: [],
      syncedSessionIds: syncedIds,
      sessionService: offlineOnceService
    });
    expect(initial.saveStatus).toBe('failed');
    expect(initial.pendingPayload).toBeTruthy();

    // First retry fails again -> payload stays intact, retry remains available
    const retry1 = await retryCompletedSessionSave({
      uid,
      pendingPayload: initial.pendingPayload,
      adaptiveResult: initial.adaptiveResult,
      syncedSessionIds: syncedIds,
      sessionService: offlineOnceService
    });
    expect(retry1.saveStatus).toBe('failed');
    expect(retry1.pendingPayload).toEqual(initial.pendingPayload);
    expect(retry1.saveError).toContain('Still offline');
    expect(syncedIds.has('sess_recovery_1')).toBe(false);
    expect(offlineOnceService.setUserGameLevel).not.toHaveBeenCalled();

    // Second retry succeeds -> session persisted & adaptive level updated once
    const retry2 = await retryCompletedSessionSave({
      uid,
      pendingPayload: retry1.pendingPayload,
      adaptiveResult: initial.adaptiveResult,
      syncedSessionIds: syncedIds,
      sessionService: offlineOnceService
    });
    expect(retry2.saveStatus).toBe('saved');
    expect(retry2.pendingPayload).toBeNull();
    expect(syncedIds.has('sess_recovery_1')).toBe(true);
    expect(offlineOnceService.setUserGameLevel).toHaveBeenCalledTimes(1);

    const savedSessions = await SessionService.getUserSessions(uid);
    expect(savedSessions).toHaveLength(1);
    expect(savedSessions[0].sessionId).toBe('sess_recovery_1');

    const summaryAfterRetry = generateSessionSummary(
      retry2.savedSession,
      initial.priorSessions,
      initial.adaptiveResult
    );
    const recoveredHtml = renderModal({
      isOpen: true,
      summary: summaryAfterRetry,
      levelChange: initial.adaptiveResult.change,
      saveStatus: 'saved',
      retrySucceeded: true,
      onPlayAgain: () => {},
      onReturnHome: () => {}
    });

    expect(recoveredHtml).toContain('Session saved! Your stars and progress are now synced.');
    expect(recoveredHtml).toContain('+3');
    expect(recoveredHtml).not.toContain('Retry Save');
  });

  it('5 & 6. prevents duplicate sessions, duplicate stars, and duplicate badges across repeated retries', async () => {
    const uid = 'demo_dedup_rewards';
    const syncedIds = new Set();

    const adaptiveResult = { nextLevel: 2, change: 'increased', applied: true };
    const pendingPayload = {
      ...baseRawMetrics,
      sessionId: 'sess_unique_retry',
      userId: uid,
      uid,
      gameTitle: 'Quick Tap',
      nextRecommendedLevel: 2
    };

    const firstRetry = await retryCompletedSessionSave({
      uid,
      pendingUid: uid,
      pendingPayload,
      adaptiveResult,
      syncedSessionIds: syncedIds,
      sessionService: SessionService
    });
    expect(firstRetry.saveStatus).toBe('saved');

    // Repeated retry calls with the same sessionId must be no-ops
    const secondRetry = await retryCompletedSessionSave({
      uid,
      pendingUid: uid,
      pendingPayload,
      adaptiveResult,
      syncedSessionIds: syncedIds,
      sessionService: SessionService
    });
    expect(secondRetry.alreadySynced).toBe(true);

    // Even direct duplicate SessionService.saveSession calls must not duplicate records or stars
    await SessionService.saveSession(uid, pendingPayload);

    const sessions = await SessionService.getUserSessions(uid);
    expect(sessions).toHaveLength(1);

    const progress = computeChildProgress(sessions);
    expect(progress.totalSessions).toBe(1);
    expect(progress.starsEarned).toBe(3); // Single 100% session = 3 stars, never 6 or 9
    expect(progress.badges.filter((b) => b.unlocked)).toHaveLength(1); // First Step only once
  });

  it('7. ignores incomplete sessions cleanly as before', async () => {
    const res = await saveCompletedSessionFlow({
      uid: 'demo_incomplete_skip',
      rawMetrics: { ...baseRawMetrics, completionStatus: 'incomplete' },
      gameTitle: 'Quick Tap',
      currentLevel: 1,
      cachedSessions: [],
      syncedSessionIds: new Set(),
      sessionService: SessionService
    });
    expect(res).toBeNull();
  });

  it('8. blocks retry on UID mismatch and never writes one user session under another user', async () => {
    const saveSpy = vi.fn();
    const res = await retryCompletedSessionSave({
      uid: 'user_b',
      pendingUid: 'user_a',
      pendingPayload: { ...baseRawMetrics, userId: 'user_a', uid: 'user_a' },
      adaptiveResult: { nextLevel: 2, change: 'increased', applied: true },
      syncedSessionIds: new Set(),
      sessionService: { saveSession: saveSpy, setUserGameLevel: vi.fn() }
    });

    expect(res.saveStatus).toBe('failed');
    expect(res.uidMismatch).toBe(true);
    expect(res.pendingPayload).toBeNull();
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('9. keeps session saved without duplicate submission or duplicate rewards when adaptive level sync fails', async () => {
    const uid = 'demo_level_fail_user';
    const syncedIds = new Set();
    const saveSpy = vi.fn((userId, payload) => SessionService.saveSession(userId, payload));
    const failingLevelService = {
      getUserSessions: vi.fn().mockResolvedValue([]),
      saveSession: saveSpy,
      setUserGameLevel: vi.fn().mockResolvedValue({
        ok: false,
        level: 1,
        message: 'Session saved, but your next difficulty level could not sync right now.'
      })
    };

    const res = await saveCompletedSessionFlow({
      uid,
      rawMetrics: { ...baseRawMetrics, sessionId: 'sess_lvl_fail_1' },
      gameTitle: 'Quick Tap',
      currentLevel: 1,
      cachedSessions: [],
      syncedSessionIds: syncedIds,
      sessionService: failingLevelService
    });

    expect(res.saveStatus).toBe('saved');
    expect(res.levelSyncStatus).toBe('failed');
    expect(res.levelSyncWarning).toContain('difficulty level could not sync');
    expect(syncedIds.has('sess_lvl_fail_1')).toBe(true);
    expect(saveSpy).toHaveBeenCalledTimes(1);

    // Retrying with same sessionId must NOT resubmit saveSession or duplicate rewards
    const retryAgain = await retryCompletedSessionSave({
      uid,
      pendingUid: uid,
      pendingPayload: { ...baseRawMetrics, sessionId: 'sess_lvl_fail_1', userId: uid, uid },
      adaptiveResult: res.adaptiveResult,
      syncedSessionIds: syncedIds,
      sessionService: failingLevelService
    });
    expect(retryAgain.alreadySynced).toBe(true);
    expect(saveSpy).toHaveBeenCalledTimes(1);

    const sessions = await SessionService.getUserSessions(uid);
    expect(sessions).toHaveLength(1);
    expect(computeChildProgress(sessions).starsEarned).toBe(3);
  });

  it('10. updates cloudLevelsCache strictly after Firestore setUserGameLevel succeeds and propagates explicit error result', async () => {
    vi.resetModules();
    const setDocMock = vi.fn();

    vi.doMock('../src/firebase/config', () => ({
      app: { name: '[DEFAULT]' },
      auth: { currentUser: { uid: 'fb_level_uid' } },
      db: { __type: 'mock-firestore' },
      functions: null,
      isFirebaseConfigured: true,
      isDemoMode: false,
      firebaseInitError: null,
      hasValidFirebaseConfig: () => true
    }));
    vi.doMock('firebase/firestore', () => ({
      collection: () => ({}),
      doc: (_db, ...parts) => ({ path: parts.join('/') }),
      getDoc: async () => ({ exists: () => false }),
      setDoc: setDocMock,
      getDocs: async () => ({ docs: [], forEach: () => {} }),
      query: () => ({}),
      where: () => ({}),
      orderBy: () => ({}),
      limit: () => ({}),
      startAfter: (cursor) => ({ type: 'startAfter', cursor })
    }));

    const { SessionService: CloudSessions } = await import('../src/firebase/sessions');

    // First write fails -> cache must stay at default 1 and return { ok: false }
    setDocMock.mockRejectedValueOnce(Object.assign(new Error('Offline'), { code: 'unavailable' }));
    const failedRes = await CloudSessions.setUserGameLevel('fb_level_uid', 'quickTap', 3);
    expect(failedRes.ok).toBe(false);
    expect(failedRes.message).toContain('unreachable');
    expect(CloudSessions.getUserGameLevel('fb_level_uid', 'quickTap')).toBe(1);

    // Second write succeeds -> cache updates to 3 and returns { ok: true, level: 3 }
    setDocMock.mockResolvedValueOnce(undefined);
    const okRes = await CloudSessions.setUserGameLevel('fb_level_uid', 'quickTap', 3);
    expect(okRes).toEqual({ ok: true, level: 3 });
    expect(CloudSessions.getUserGameLevel('fb_level_uid', 'quickTap')).toBe(3);
  });

  describe('Phase 2B — Outbox Integration with sessionPersistence', () => {
    it('enqueues failed Firebase save preserving sessionId and excludes Demo Mode from outbox', async () => {
      const cloudUid = 'fb_user_outbox_1';
      const failingService = {
        getUserSessions: vi.fn().mockResolvedValue([]),
        saveSession: vi.fn().mockRejectedValue(Object.assign(new Error('Offline'), { code: 'unavailable' })),
        setUserGameLevel: vi.fn()
      };

      const cloudFail = await saveCompletedSessionFlow({
        uid: cloudUid,
        authenticatedUid: cloudUid,
        enableOutbox: true,
        rawMetrics: { ...baseRawMetrics, sessionId: 'sess_persist_id_99' },
        gameTitle: 'Quick Tap',
        currentLevel: 1,
        cachedSessions: [],
        syncedSessionIds: new Set(),
        sessionService: failingService
      });

      expect(cloudFail.saveStatus).toBe('failed');
      expect(cloudFail.outboxSaved).toBe(true);
      const queued = getPendingSessions(cloudUid);
      expect(queued.sessions).toHaveLength(1);
      expect(queued.sessions[0].sessionId).toBe('sess_persist_id_99');
      expect(queued.sessions[0].sessionSynced).toBe(false);
      expect(queued.sessions[0].levelSynced).toBe(false);

      // Demo Mode must NOT write to luma_outbox_v1_*
      const demoUid = 'guest_demo_user';
      const demoFail = await saveCompletedSessionFlow({
        uid: demoUid,
        authenticatedUid: demoUid,
        enableOutbox: false,
        rawMetrics: { ...baseRawMetrics, sessionId: 'sess_demo_no_outbox' },
        gameTitle: 'Quick Tap',
        currentLevel: 1,
        cachedSessions: [],
        syncedSessionIds: new Set(),
        sessionService: failingService
      });
      expect(demoFail.saveStatus).toBe('failed');
      expect(demoFail.outboxSaved).toBe(false);
      expect(localStorage.getItem(getOutboxStorageKey(demoUid))).toBeNull();
    });

    it('blocks User B from reading or retrying User A outbox queue', async () => {
      const userA = 'fb_user_alpha';
      const userB = 'fb_user_beta';
      const failingService = {
        getUserSessions: vi.fn().mockResolvedValue([]),
        saveSession: vi.fn().mockRejectedValue(new Error('Offline')),
        setUserGameLevel: vi.fn()
      };

      await saveCompletedSessionFlow({
        uid: userA,
        authenticatedUid: userA,
        enableOutbox: true,
        rawMetrics: { ...baseRawMetrics, sessionId: 'sess_alpha_only' },
        gameTitle: 'Quick Tap',
        currentLevel: 1,
        cachedSessions: [],
        syncedSessionIds: new Set(),
        sessionService: failingService
      });

      // User B loading own outbox sees 0 entries
      const loadB = loadAuthenticatedOutbox({ uid: userB, authenticatedUid: userB, enableOutbox: true });
      expect(loadB.sessions).toHaveLength(0);

      // Attempted cross-UID load (uid=A while authenticatedUid=B) returns empty
      const spoofLoad = loadAuthenticatedOutbox({ uid: userA, authenticatedUid: userB, enableOutbox: true });
      expect(spoofLoad.sessions).toHaveLength(0);

      // Attempted retry of User A's entry under User B fails with uidMismatch and writes nothing
      const entryA = getPendingSessions(userA).sessions[0];
      const saveSpy = vi.fn();
      const retryBlocked = await retryQueuedOutboxEntry({
        uid: userB,
        authenticatedUid: userB,
        entry: entryA,
        syncedSessionIds: new Set(),
        sessionService: { saveSession: saveSpy, setUserGameLevel: vi.fn() }
      });
      expect(retryBlocked.saveStatus).toBe('failed');
      expect(retryBlocked.uidMismatch).toBe(true);
      expect(saveSpy).not.toHaveBeenCalled();
      expect(getPendingSessions(userA).sessions).toHaveLength(1);
    });

    it('preserves sessionSynced=true when level sync fails and retries ONLY setUserGameLevel later', async () => {
      const cloudUid = 'fb_user_lvl_retry';
      const syncedIds = new Set();
      const savedStore = [];
      const saveSpy = vi.fn(async (_uid, payload) => {
        if (!savedStore.some((s) => s.sessionId === payload.sessionId)) {
          savedStore.push(payload);
        }
        return payload;
      });
      const levelSpy = vi
        .fn()
        .mockResolvedValueOnce({ ok: false, level: 1, message: 'Level write unavailable' })
        .mockResolvedValueOnce({ ok: true, level: 2 });

      const service = {
        getUserSessions: vi.fn().mockResolvedValue([]),
        saveSession: saveSpy,
        setUserGameLevel: levelSpy
      };

      const initial = await saveCompletedSessionFlow({
        uid: cloudUid,
        authenticatedUid: cloudUid,
        enableOutbox: true,
        rawMetrics: { ...baseRawMetrics, sessionId: 'sess_lvl_outbox_1' },
        gameTitle: 'Quick Tap',
        currentLevel: 1,
        cachedSessions: [],
        syncedSessionIds: syncedIds,
        sessionService: service
      });

      expect(initial.saveStatus).toBe('saved');
      expect(initial.levelSyncStatus).toBe('failed');
      expect(initial.outboxSaved).toBe(true);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      const pending = getPendingSessions(cloudUid).sessions;
      expect(pending).toHaveLength(1);
      expect(pending[0].sessionSynced).toBe(true);
      expect(pending[0].levelSynced).toBe(false);
      expect(pending[0].targetLevel).toBe(2);

      // Retry queued entry -> must NOT call saveSession again; calls ONLY setUserGameLevel
      const retryEntryRes = await retryQueuedOutboxEntry({
        uid: cloudUid,
        authenticatedUid: cloudUid,
        entry: pending[0],
        syncedSessionIds: syncedIds,
        sessionService: service
      });

      expect(retryEntryRes.saveStatus).toBe('saved');
      expect(retryEntryRes.levelSyncStatus).toBe('synced');
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(levelSpy).toHaveBeenCalledTimes(2);
      expect(savedStore).toHaveLength(1);
      expect(getPendingSessions(cloudUid).sessions).toHaveLength(0);
    });

    it('degrades gracefully without crashing or claiming outbox success when localStorage throws', async () => {
      const cloudUid = 'fb_user_quota_err';
      const originalSetItem = globalThis.localStorage.setItem;
      globalThis.localStorage.setItem = () => {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      };

      const failingService = {
        getUserSessions: vi.fn().mockResolvedValue([]),
        saveSession: vi.fn().mockRejectedValue(new Error('Network down')),
        setUserGameLevel: vi.fn()
      };

      try {
        const res = await saveCompletedSessionFlow({
          uid: cloudUid,
          authenticatedUid: cloudUid,
          enableOutbox: true,
          rawMetrics: { ...baseRawMetrics, sessionId: 'sess_quota_1' },
          gameTitle: 'Quick Tap',
          currentLevel: 1,
          cachedSessions: [],
          syncedSessionIds: new Set(),
          sessionService: failingService
        });

        expect(res.saveStatus).toBe('failed');
        expect(res.outboxSaved).toBe(false);
        expect(res.outboxWarning).toBeTruthy();
        expect(res.pendingPayload.sessionId).toBe('sess_quota_1');
      } finally {
        globalThis.localStorage.setItem = originalSetItem;
      }
    });
  });
});
