// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { mockFirebaseAuth, mockAuthState } = vi.hoisted(() => ({
  mockFirebaseAuth: {
    currentUser: { uid: 'fb_sync_user_a' }
  },
  mockAuthState: {
    currentUser: {
      uid: 'fb_sync_user_a',
      displayName: 'Alex',
      role: 'child',
      isDemo: false
    },
    isDemoMode: false
  }
}));

vi.mock('../src/firebase/config', () => ({
  app: { name: '[DEFAULT]' },
  auth: mockFirebaseAuth,
  db: { __type: 'mock-firestore' },
  functions: null,
  isFirebaseConfigured: true,
  isDemoMode: false,
  firebaseInitError: null,
  hasValidFirebaseConfig: () => true
}));

vi.mock('../src/context/AuthContext', () => ({
  AuthProvider: ({ children }) => React.createElement(React.Fragment, null, children),
  useAuth: () => mockAuthState
}));

import { ChildView } from '../src/dashboard/ChildView';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { SessionService } from '../src/firebase/sessions';
import {
  enqueuePendingSession,
  getPendingSessions,
  getOutboxStorageKey
} from '../src/engine/sessionOutbox';
import {
  MAX_AUTO_SYNC_ATTEMPTS,
  syncUserOutbox,
  computeOutboxBackoffMs
} from '../src/engine/outboxSync';

function makeCompletedPayload(uid, sessionId, overrides = {}) {
  return {
    sessionId,
    userId: uid,
    uid,
    gameId: 'quickTap',
    gameName: 'Quick Tap',
    gameTitle: 'Quick Tap',
    score: 1150,
    correctResponses: 10,
    incorrectResponses: 0,
    accuracy: 100,
    averageReactionTime: 340,
    duration: 35,
    difficultyLevel: 1,
    nextRecommendedLevel: 2,
    completedAt: '2026-12-10T04:00:00.000Z',
    completionStatus: 'completed',
    ...overrides
  };
}

function renderChildView(props = {}) {
  return React.createElement(
    AccessibilityProvider,
    null,
    React.createElement(
      AudioProvider,
      null,
      React.createElement(ChildView, {
        activeSection: 'home',
        navNonce: 0,
        onChangeSection: () => {},
        ...props
      })
    )
  );
}

async function flushAsync(turns = 6) {
  for (let i = 0; i < turns; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

describe('Phase 2C — Safe Automatic Outbox Synchronization', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    if (!window.matchMedia) {
      window.matchMedia = () => ({ matches: false });
    }
    if (!window.scrollTo) {
      window.scrollTo = () => {};
    }
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible'
    });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    mockFirebaseAuth.currentUser = { uid: 'fb_sync_user_a' };
    mockAuthState.currentUser = {
      uid: 'fb_sync_user_a',
      displayName: 'Alex',
      role: 'child',
      isDemo: false
    };
    mockAuthState.isDemoMode = false;
  });

  afterEach(async () => {
    vi.useRealTimers();
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('1. triggers FIFO automatic sync on browser online event, preserves sessionId, refreshes sessions, and shows concise status', async () => {
    const uid = 'fb_sync_user_a';
    enqueuePendingSession(
      uid,
      makeCompletedPayload(uid, 'sess_fifo_2', { completedAt: '2026-12-10T04:02:00.000Z' })
    );
    enqueuePendingSession(
      uid,
      makeCompletedPayload(uid, 'sess_fifo_1', { completedAt: '2026-12-10T04:01:00.000Z' })
    );

    const cloudSessions = [];
    const saveSpy = vi
      .spyOn(SessionService, 'saveSession')
      // Reject during initial auth mount so items wait for online event
      .mockRejectedValueOnce(Object.assign(new Error('Offline'), { code: 'unavailable' }))
      .mockImplementation(async (_u, payload) => {
        cloudSessions.push(payload);
        return payload;
      });
    vi.spyOn(SessionService, 'getUserSessions').mockImplementation(async () => [...cloudSessions]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});
    vi.spyOn(SessionService, 'setUserGameLevel').mockResolvedValue({ ok: true, level: 2 });

    vi.useFakeTimers();
    await act(async () => {
      root.render(renderChildView());
    });
    await flushAsync();

    // Still queued with backoff after initial offline attempt
    expect(getPendingSessions(uid).sessions).toHaveLength(2);
    expect(container.querySelector('[data-testid="pending-outbox-banner"]')).not.toBeNull();

    // Advance past first backoff window (2000ms) only? Instead simulate offline remaining and reconnect right before online event
    // Clear nextRetryAt via second offline or simply advance timers AFTER setting saveSpy back, wait: test explicit online event!
    // Re-seed clean timestamps without pending backoff by advancing system clock past backoff, then dispatch online event
    vi.setSystemTime(Date.now() + 5000);

    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await flushAsync(8);

    const savedOrder = saveSpy.mock.calls.slice(1).map((c) => c[1].sessionId);
    expect(savedOrder).toEqual(['sess_fifo_1', 'sess_fifo_2']);
    expect(getPendingSessions(uid).sessions).toHaveLength(0);
    expect(cloudSessions).toHaveLength(2);
    expect(container.querySelector('[data-testid="pending-outbox-banner"]')).toBeNull();
    const successBanner = container.querySelector('[data-testid="outbox-success-banner"]');
    expect(successBanner).not.toBeNull();
    expect(successBanner.textContent).toContain('2 pending sessions synced');
  });

  it('2. triggers automatic sync when authentication is restored to a valid Firebase user', async () => {
    const uid = 'fb_sync_user_a';
    enqueuePendingSession(uid, makeCompletedPayload(uid, 'sess_auth_restore_1'));

    const cloudSessions = [];
    const saveSpy = vi.spyOn(SessionService, 'saveSession').mockImplementation(async (_u, payload) => {
      cloudSessions.push(payload);
      return payload;
    });
    vi.spyOn(SessionService, 'getUserSessions').mockImplementation(async () => [...cloudSessions]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});

    // Start unauthenticated (auth not yet restored)
    mockFirebaseAuth.currentUser = null;
    mockAuthState.currentUser = null;

    await act(async () => {
      root.render(renderChildView());
    });
    await flushAsync();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(getPendingSessions(uid).sessions).toHaveLength(1);

    // Restore Firebase authentication -> automatically syncs queued entry
    mockFirebaseAuth.currentUser = { uid };
    mockAuthState.currentUser = {
      uid,
      displayName: 'Alex',
      role: 'child',
      isDemo: false
    };

    await act(async () => {
      root.render(renderChildView({ navNonce: 1 }));
    });
    await flushAsync(8);

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(saveSpy.mock.calls[0][1].sessionId).toBe('sess_auth_restore_1');
    expect(getPendingSessions(uid).sessions).toHaveLength(0);
  });

  it('3. triggers automatic sync when document visibility returns to visible (and ignores hidden)', async () => {
    const uid = 'fb_sync_user_a';
    const cloudSessions = [];
    vi.spyOn(SessionService, 'getUserSessions').mockImplementation(async () => [...cloudSessions]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});
    const saveSpy = vi.spyOn(SessionService, 'saveSession').mockImplementation(async (_u, payload) => {
      cloudSessions.push(payload);
      return payload;
    });

    await act(async () => {
      root.render(renderChildView());
    });
    await flushAsync();

    // Enqueue pending record while user is on another tab (hidden)
    enqueuePendingSession(uid, makeCompletedPayload(uid, 'sess_vis_1'));

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await flushAsync();
    expect(saveSpy).not.toHaveBeenCalled();
    expect(getPendingSessions(uid).sessions).toHaveLength(1);

    // Document becomes visible again -> automatic sync runs
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await flushAsync(8);

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(saveSpy.mock.calls[0][1].sessionId).toBe('sess_vis_1');
    expect(getPendingSessions(uid).sessions).toHaveLength(0);
  });

  it('4. never syncs or touches outbox in Demo Mode across auth, online, or visibility triggers', async () => {
    const demoUid = 'guest_demo_user';
    mockFirebaseAuth.currentUser = null;
    mockAuthState.currentUser = {
      uid: demoUid,
      displayName: 'Guest',
      role: 'child',
      isDemo: true
    };
    mockAuthState.isDemoMode = true;

    const saveSpy = vi.spyOn(SessionService, 'saveSession').mockResolvedValue(null);
    vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});

    await act(async () => {
      root.render(renderChildView());
    });
    await flushAsync();

    await act(async () => {
      window.dispatchEvent(new Event('online'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await flushAsync();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem(getOutboxStorageKey(demoUid))).toBeNull();
  });

  it('5. blocks Firestore writes on UID mismatch (auth mismatch or mid-sync account switch)', async () => {
    const userA = 'fb_sync_user_a';
    const userB = 'fb_sync_user_b';
    enqueuePendingSession(userA, makeCompletedPayload(userA, 'sess_uid_1'));
    enqueuePendingSession(userA, makeCompletedPayload(userA, 'sess_uid_2', { completedAt: '2026-12-10T04:05:00.000Z' }));

    let liveAuthUid = userB;
    const saveSpy = vi.fn();

    // Case A: Active auth UID != outbox UID
    const blockedRes = await syncUserOutbox({
      uid: userA,
      authenticatedUid: userA,
      getAuthenticatedUid: () => liveAuthUid,
      enableOutbox: true,
      sessionService: { saveSession: saveSpy, setUserGameLevel: vi.fn() }
    });
    expect(blockedRes.uidMismatch).toBe(true);
    expect(saveSpy).not.toHaveBeenCalled();
    expect(getPendingSessions(userA).sessions).toHaveLength(2);

    // Case B: Auth switches mid-batch after first entry -> second entry must NOT write
    liveAuthUid = userA;
    saveSpy.mockImplementationOnce(async (_u, payload) => {
      liveAuthUid = userB; // Account changes before 2nd entry starts
      return payload;
    });

    const partialRes = await syncUserOutbox({
      uid: userA,
      authenticatedUid: userA,
      getAuthenticatedUid: () => liveAuthUid,
      enableOutbox: true,
      sessionService: { saveSession: saveSpy, setUserGameLevel: vi.fn() }
    });

    expect(partialRes.uidMismatch).toBe(true);
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(getPendingSessions(userA).sessions.map((s) => s.sessionId)).toEqual(['sess_uid_2']);
  });

  it('6. prevents overlapping sync runs within the same tab across simultaneous triggers', async () => {
    const uid = 'fb_sync_user_a';
    enqueuePendingSession(uid, makeCompletedPayload(uid, 'sess_mutex_1'));

    let resolveFirstSave;
    const saveSpy = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFirstSave = resolve;
        })
    );

    const service = {
      saveSession: saveSpy,
      setUserGameLevel: vi.fn().mockResolvedValue({ ok: true, level: 2 })
    };

    const run1 = syncUserOutbox({
      uid,
      authenticatedUid: uid,
      enableOutbox: true,
      trigger: 'online',
      sessionService: service
    });
    const run2 = syncUserOutbox({
      uid,
      authenticatedUid: uid,
      enableOutbox: true,
      trigger: 'visibility',
      sessionService: service
    });

    // Wait a tick for run1 to reach saveSession while run2 immediately skips
    await Promise.resolve();
    const res2 = await run2;
    expect(res2.skipped).toBe(true);
    expect(res2.reason).toBe('already-syncing-in-tab');
    expect(saveSpy).toHaveBeenCalledTimes(1);

    resolveFirstSave(makeCompletedPayload(uid, 'sess_mutex_1'));
    const res1 = await run1;
    expect(res1.completedCount).toBe(1);
    expect(getPendingSessions(uid).sessions).toHaveLength(0);
  });

  it('7. coordinates cross-tab execution via navigator.locks so two tabs never process the same entry', async () => {
    const uid = 'fb_sync_user_a';
    enqueuePendingSession(uid, makeCompletedPayload(uid, 'sess_tab_lock_1'));

    const activeLocks = new Set();
    const mockLocks = {
      request: async (name, _opts, callback) => {
        if (activeLocks.has(name)) {
          return callback(null);
        }
        activeLocks.add(name);
        try {
          return await callback({ name, mode: 'exclusive' });
        } finally {
          activeLocks.delete(name);
        }
      }
    };

    let releaseTab1Write;
    const tab1Save = vi.fn(
      () =>
        new Promise((resolve) => {
          releaseTab1Write = resolve;
        })
    );
    const tab2Save = vi.fn();

    // Two different UIDs would run independently; same UID across two tabs must NOT both write
    // Simulate two concurrent callers passing separate in-tab state or sequential lock contention via custom locksApi
    // Note: in-tab mutex shares `uid` in the same JS module, so we verify navigator.locks directly + fallback
    const { acquireCrossTabOutboxLock } = await import('../src/engine/outboxSync');

    const p1 = acquireCrossTabOutboxLock(
      uid,
      async (mode) => {
        expect(mode).toBe('web-locks');
        await tab1Save();
        return 'tab1-wrote';
      },
      mockLocks
    );

    const p2 = acquireCrossTabOutboxLock(
      uid,
      async () => {
        tab2Save();
        return 'tab2-wrote';
      },
      mockLocks
    );

    await Promise.resolve();
    const out2 = await p2;
    expect(out2.acquired).toBe(false);
    expect(out2.lockMode).toBe('web-locks');
    expect(tab2Save).not.toHaveBeenCalled();

    releaseTab1Write();
    const out1 = await p1;
    expect(out1.acquired).toBe(true);
    expect(out1.result).toBe('tab1-wrote');
    expect(tab1Save).toHaveBeenCalledTimes(1);

    // Fallback check when navigator.locks is unsupported
    const fallbackOut = await acquireCrossTabOutboxLock(uid, async (m) => m, undefined);
    expect(fallbackOut.lockMode).toBe('fallback-shared');
  });

  it('8. retries transient errors with bounded exponential backoff and stops after MAX_AUTO_SYNC_ATTEMPTS', async () => {
    const uid = 'fb_sync_user_a';
    enqueuePendingSession(uid, makeCompletedPayload(uid, 'sess_backoff_1'));

    let now = 1_000_000;
    const saveSpy = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('Network unavailable'), { code: 'unavailable' }));
    const service = { saveSession: saveSpy, setUserGameLevel: vi.fn() };

    for (let attempt = 1; attempt <= MAX_AUTO_SYNC_ATTEMPTS; attempt += 1) {
      const res = await syncUserOutbox({
        uid,
        authenticatedUid: uid,
        enableOutbox: true,
        mode: 'auto',
        sessionService: service,
        nowFn: () => now
      });

      expect(res.transientFailedCount).toBe(1);
      const entry = getPendingSessions(uid).sessions[0];
      expect(entry.attempts).toBe(attempt);
      expect(entry.status).toBe('pending');

      if (attempt < MAX_AUTO_SYNC_ATTEMPTS) {
        const expectedDelay = computeOutboxBackoffMs(attempt);
        expect(entry.nextRetryAt).toBe(now + expectedDelay);

        // Triggering before backoff expires must NOT retry early
        const earlySkip = await syncUserOutbox({
          uid,
          authenticatedUid: uid,
          enableOutbox: true,
          mode: 'auto',
          sessionService: service,
          nowFn: () => now + 100
        });
        expect(earlySkip.processedCount).toBe(0);
        now = entry.nextRetryAt;
      } else {
        expect(entry.nextRetryAt).toBeNull();
      }
    }

    expect(saveSpy).toHaveBeenCalledTimes(MAX_AUTO_SYNC_ATTEMPTS);

    // Extra auto-sync triggers after reaching MAX_AUTO_SYNC_ATTEMPTS make 0 further automatic attempts
    const afterMax = await syncUserOutbox({
      uid,
      authenticatedUid: uid,
      enableOutbox: true,
      mode: 'auto',
      sessionService: service,
      nowFn: () => now + 120_000
    });
    expect(afterMax.processedCount).toBe(0);
    expect(afterMax.exhaustedCount).toBe(1);
    expect(saveSpy).toHaveBeenCalledTimes(MAX_AUTO_SYNC_ATTEMPTS);
    expect(getPendingSessions(uid).sessions).toHaveLength(1);
  });

  it('9. marks permanent failures as failed_permanent and never auto-retries them across subsequent triggers', async () => {
    const uid = 'fb_sync_user_a';
    enqueuePendingSession(uid, makeCompletedPayload(uid, 'sess_perm_1'));

    const saveSpy = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('Permission denied'), { code: 'permission-denied' }));
    const service = { saveSession: saveSpy, setUserGameLevel: vi.fn() };

    const first = await syncUserOutbox({
      uid,
      authenticatedUid: uid,
      enableOutbox: true,
      mode: 'auto',
      trigger: 'online',
      sessionService: service
    });

    expect(first.permanentFailedCount).toBe(1);
    expect(first.nextRetryAt).toBeNull();
    expect(saveSpy).toHaveBeenCalledTimes(1);

    const stored = getPendingSessions(uid).sessions[0];
    expect(stored.status).toBe('failed_permanent');
    expect(stored.lastErrorCode).toBe('permission-denied');

    // Subsequent auto triggers (online, visibility, auth) must NOT keep retrying permanent failures
    const second = await syncUserOutbox({
      uid,
      authenticatedUid: uid,
      enableOutbox: true,
      mode: 'auto',
      trigger: 'visibility',
      sessionService: service
    });
    expect(second.processedCount).toBe(0);
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(getPendingSessions(uid).sessions).toHaveLength(1);
  });

  it('10. retries only adaptive level sync when sessionSynced is already true', async () => {
    const uid = 'fb_sync_user_a';
    enqueuePendingSession(uid, makeCompletedPayload(uid, 'sess_lvl_only_auto'), {
      sessionSynced: true,
      levelSynced: false,
      adaptiveApplied: true,
      targetLevel: 3
    });

    const saveSpy = vi.fn();
    const levelSpy = vi.fn().mockResolvedValue({ ok: true, level: 3 });

    const res = await syncUserOutbox({
      uid,
      authenticatedUid: uid,
      enableOutbox: true,
      mode: 'auto',
      trigger: 'online',
      sessionService: { saveSession: saveSpy, setUserGameLevel: levelSpy }
    });

    expect(res.completedCount).toBe(1);
    expect(saveSpy).not.toHaveBeenCalled();
    expect(levelSpy).toHaveBeenCalledTimes(1);
    expect(levelSpy).toHaveBeenCalledWith(uid, 'quickTap', 3);
    expect(getPendingSessions(uid).sessions).toHaveLength(0);
  });

  it('11. removes all online and visibilitychange listeners cleanly when ChildView unmounts', async () => {
    vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});
    const saveSpy = vi.spyOn(SessionService, 'saveSession').mockResolvedValue(null);

    const winAddSpy = vi.spyOn(window, 'addEventListener');
    const winRemoveSpy = vi.spyOn(window, 'removeEventListener');
    const docAddSpy = vi.spyOn(document, 'addEventListener');
    const docRemoveSpy = vi.spyOn(document, 'removeEventListener');

    await act(async () => {
      root.render(renderChildView());
    });
    await flushAsync();

    const onlineAdded = winAddSpy.mock.calls.filter((c) => c[0] === 'online');
    const visAdded = docAddSpy.mock.calls.filter((c) => c[0] === 'visibilitychange');
    expect(onlineAdded).toHaveLength(1);
    expect(visAdded).toHaveLength(1);

    await act(async () => {
      root.unmount();
    });

    expect(winRemoveSpy).toHaveBeenCalledWith('online', onlineAdded[0][1]);
    expect(docRemoveSpy).toHaveBeenCalledWith('visibilitychange', visAdded[0][1]);

    // Enqueue after unmount & fire events -> zero sync calls
    enqueuePendingSession('fb_sync_user_a', makeCompletedPayload('fb_sync_user_a', 'sess_after_unmount'));
    window.dispatchEvent(new Event('online'));
    document.dispatchEvent(new Event('visibilitychange'));
    await flushAsync();

    expect(saveSpy).not.toHaveBeenCalled();

    // Recreate empty root for clean afterEach unmount
    root = createRoot(container);
  });
});
