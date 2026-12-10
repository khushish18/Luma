// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { mockFirebaseAuth, mockAuthState } = vi.hoisted(() => ({
  mockFirebaseAuth: {
    currentUser: { uid: 'fb_outbox_user_a' }
  },
  mockAuthState: {
    currentUser: {
      uid: 'fb_outbox_user_a',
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

let mockSessionCounter = 0;
vi.mock('../src/games/QuickTap', () => ({
  QuickTap: ({ onComplete, onExit }) =>
    React.createElement(
      'div',
      { 'data-testid': 'mock-quick-tap' },
      React.createElement(
        'button',
        {
          type: 'button',
          onClick: () =>
            onComplete({
              sessionId: `sess_cloud_${++mockSessionCounter}`,
              gameId: 'quickTap',
              level: 1,
              score: 1200,
              correctResponses: 10,
              incorrectResponses: 0,
              accuracy: 100,
              averageReactionTime: 340,
              duration: 35,
              completionStatus: 'completed'
            })
        },
        'Finish Mock Game'
      ),
      React.createElement('button', { type: 'button', onClick: onExit }, 'Exit Mock Game')
    )
}));

import { ChildView } from '../src/dashboard/ChildView';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { SessionService } from '../src/firebase/sessions';
import { getPendingSessions, getOutboxStorageKey } from '../src/engine/sessionOutbox';

function renderChildView(container, props = {}) {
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

function findButtonByText(rootEl, text) {
  return Array.from(rootEl.querySelectorAll('button')).find((b) =>
    b.textContent.includes(text)
  );
}

async function flushAsync(turns = 4) {
  for (let i = 0; i < turns; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

describe('Phase 2B — ChildView Persistent Outbox DOM Integration', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    mockSessionCounter = 0;
    if (!window.matchMedia) {
      window.matchMedia = () => ({ matches: false });
    }
    if (!window.scrollTo) {
      window.scrollTo = () => {};
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockFirebaseAuth.currentUser = { uid: 'fb_outbox_user_a' };
    mockAuthState.currentUser = {
      uid: 'fb_outbox_user_a',
      displayName: 'Alex',
      role: 'child',
      isDemo: false
    };
    mockAuthState.isDemoMode = false;
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('enqueues failed save, survives ChildView remount/reload, isolates accounts, and syncs once with original sessionId', async () => {
    const cloudStoreByUid = {
      fb_outbox_user_a: [],
      fb_outbox_user_b: []
    };
    const levelStoreByUid = {};

    vi.spyOn(SessionService, 'getUserSessions').mockImplementation(async (uid) => [
      ...(cloudStoreByUid[uid] || [])
    ]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockImplementation(async (uid) => ({
      ...(levelStoreByUid[uid] || {})
    }));
    vi.spyOn(SessionService, 'getUserGameLevel').mockImplementation(
      (uid, gameId) => levelStoreByUid[uid]?.[gameId] || 1
    );
    const setLevelSpy = vi
      .spyOn(SessionService, 'setUserGameLevel')
      .mockImplementation(async (uid, gameId, level) => {
        levelStoreByUid[uid] = { ...(levelStoreByUid[uid] || {}), [gameId]: level };
        return { ok: true, level };
      });
    const saveSpy = vi
      .spyOn(SessionService, 'saveSession')
      .mockRejectedValue(new Error('Offline during initial save'));

    await act(async () => {
      root.render(renderChildView(container));
    });
    await flushAsync();

    // Launch Quick Tap and complete session offline
    await act(async () => {
      findButtonByText(container, 'Quick Tap').click();
    });
    await act(async () => {
      findButtonByText(container, 'Finish Mock Game').click();
    });
    await flushAsync();

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Session Not Saved Yet');
    expect(container.textContent).toContain('Queued locally for your account');
    expect(getPendingSessions('fb_outbox_user_a').sessions).toHaveLength(1);
    expect(getPendingSessions('fb_outbox_user_a').sessions[0].sessionId).toBe('sess_cloud_1');

    // Discard modal -> return home -> pending outbox banner must show accurate count & NOT award stars yet
    await act(async () => {
      findButtonByText(container, 'Home').click();
    });
    await act(async () => {
      findButtonByText(container, 'Discard & Continue').click();
    });
    await flushAsync();

    const banner = container.querySelector('[data-testid="pending-outbox-banner"]');
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain('1 pending session queued');
    expect(banner.textContent).toContain('Retry Sync');

    // Simulate full browser reload by unmounting ChildView and remounting fresh root
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root.render(renderChildView(container));
    });
    await flushAsync();

    const reloadedBanner = container.querySelector('[data-testid="pending-outbox-banner"]');
    expect(reloadedBanner).not.toBeNull();
    expect(reloadedBanner.textContent).toContain('1 pending session queued');

    // Switch to User B -> User A queue must NOT be visible or accessible
    mockFirebaseAuth.currentUser = { uid: 'fb_outbox_user_b' };
    mockAuthState.currentUser = {
      uid: 'fb_outbox_user_b',
      displayName: 'Maya',
      role: 'child',
      isDemo: false
    };
    await act(async () => {
      root.render(renderChildView(container, { navNonce: 1 }));
    });
    await flushAsync();
    expect(container.querySelector('[data-testid="pending-outbox-banner"]')).toBeNull();

    // Switch back to User A and reconnect Firestore
    mockFirebaseAuth.currentUser = { uid: 'fb_outbox_user_a' };
    mockAuthState.currentUser = {
      uid: 'fb_outbox_user_a',
      displayName: 'Alex',
      role: 'child',
      isDemo: false
    };
    saveSpy.mockImplementation(async (uid, payload) => {
      if (!cloudStoreByUid[uid].some((s) => s.sessionId === payload.sessionId)) {
        cloudStoreByUid[uid].push(payload);
      }
      return payload;
    });

    await act(async () => {
      root.render(renderChildView(container, { navNonce: 2 }));
    });
    await flushAsync();

    const syncBtn = findButtonByText(container, 'Retry Sync');
    expect(syncBtn).toBeTruthy();

    await act(async () => {
      syncBtn.click();
    });
    await flushAsync(6);

    // Original sessionId preserved on synced call, entry removed cleanly, level updated, stars now awarded once
    const successfulCalls = saveSpy.mock.calls.filter((c) => c[1]?.sessionId === 'sess_cloud_1');
    expect(successfulCalls.length).toBeGreaterThanOrEqual(2);
    expect(setLevelSpy).toHaveBeenCalledTimes(1);
    expect(cloudStoreByUid.fb_outbox_user_a).toHaveLength(1);
    expect(cloudStoreByUid.fb_outbox_user_a[0].sessionId).toBe('sess_cloud_1');
    expect(getPendingSessions('fb_outbox_user_a').sessions).toHaveLength(0);
    expect(container.querySelector('[data-testid="pending-outbox-banner"]')).toBeNull();
  });

  it('keeps level-only update in outbox when session succeeds but level write fails, then retries only level sync', async () => {
    const cloudStore = [];
    vi.spyOn(SessionService, 'getUserSessions').mockImplementation(async () => [...cloudStore]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});
    vi.spyOn(SessionService, 'getUserGameLevel').mockReturnValue(1);
    const saveSpy = vi.spyOn(SessionService, 'saveSession').mockImplementation(async (_uid, payload) => {
      if (!cloudStore.some((s) => s.sessionId === payload.sessionId)) {
        cloudStore.push(payload);
      }
      return payload;
    });
    const setLevelSpy = vi
      .spyOn(SessionService, 'setUserGameLevel')
      .mockResolvedValueOnce({
        ok: false,
        level: 1,
        message: 'Difficulty level could not sync right now.'
      })
      .mockResolvedValueOnce({ ok: true, level: 2 });

    await act(async () => {
      root.render(renderChildView(container));
    });
    await flushAsync();

    await act(async () => {
      findButtonByText(container, 'Quick Tap').click();
    });
    await act(async () => {
      findButtonByText(container, 'Finish Mock Game').click();
    });
    await flushAsync();

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(setLevelSpy).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Difficulty level could not sync right now.');

    // Exit modal back Home -> banner should show 1 difficulty level update waiting to sync
    await act(async () => {
      findButtonByText(container, 'Home').click();
    });
    await flushAsync();

    const banner = container.querySelector('[data-testid="pending-outbox-banner"]');
    expect(banner).not.toBeNull();
    expect(banner.textContent).toContain('1 difficulty level update waiting to sync');

    // Retry Sync -> calls setUserGameLevel only (NO second saveSession) and clears banner
    await act(async () => {
      findButtonByText(banner, 'Retry Sync').click();
    });
    await flushAsync(6);

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(setLevelSpy).toHaveBeenCalledTimes(2);
    expect(cloudStore).toHaveLength(1);
    expect(getPendingSessions('fb_outbox_user_a').sessions).toHaveLength(0);
    expect(container.querySelector('[data-testid="pending-outbox-banner"]')).toBeNull();
  });

  it('does not write to outbox in Demo Mode and recovers gracefully if localStorage fails', async () => {
    vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});
    vi.spyOn(SessionService, 'getUserGameLevel').mockReturnValue(1);
    vi.spyOn(SessionService, 'saveSession').mockRejectedValue(new Error('Offline'));

    // Case 1: Demo user does not use Firebase outbox
    mockAuthState.currentUser = {
      uid: 'guest_demo_user',
      displayName: 'Guest',
      role: 'child',
      isDemo: true
    };
    mockAuthState.isDemoMode = true;

    await act(async () => {
      root.render(renderChildView(container));
    });
    await flushAsync();

    await act(async () => {
      findButtonByText(container, 'Quick Tap').click();
    });
    await act(async () => {
      findButtonByText(container, 'Finish Mock Game').click();
    });
    await flushAsync();

    expect(container.textContent).toContain('Session Not Saved Yet');
    expect(localStorage.getItem(getOutboxStorageKey('guest_demo_user'))).toBeNull();

    // Case 2: Cloud user with failing localStorage.setItem does not crash and surfaces warning
    mockFirebaseAuth.currentUser = { uid: 'fb_outbox_user_a' };
    mockAuthState.currentUser = {
      uid: 'fb_outbox_user_a',
      displayName: 'Alex',
      role: 'child',
      isDemo: false
    };
    mockAuthState.isDemoMode = false;

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    await act(async () => {
      root.render(renderChildView(container, { navNonce: 3 }));
    });
    await flushAsync();

    await act(async () => {
      findButtonByText(container, 'Quick Tap').click();
    });
    await act(async () => {
      findButtonByText(container, 'Finish Mock Game').click();
    });
    await flushAsync();

    expect(container.textContent).toContain('Session Not Saved Yet');
    expect(container.textContent).toContain('Retry Save');
    setItemSpy.mockRestore();
  });
});
