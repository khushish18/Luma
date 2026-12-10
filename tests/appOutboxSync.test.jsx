// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { mockFirebaseAuth, mockAuthState } = vi.hoisted(() => ({
  mockFirebaseAuth: {
    currentUser: { uid: 'fb_app_user_a' }
  },
  mockAuthState: {
    currentUser: {
      uid: 'fb_app_user_a',
      displayName: 'Alex',
      role: 'child',
      primaryRole: 'child',
      isDemo: false
    },
    loading: false,
    isFirebaseConfigured: true,
    isDemoMode: false,
    login: vi.fn(),
    register: vi.fn(),
    guestLogin: vi.fn(),
    switchRole: vi.fn((nextRole) => {
      if (mockAuthState.currentUser) {
        mockAuthState.currentUser = { ...mockAuthState.currentUser, role: nextRole };
      }
    }),
    logout: vi.fn(async () => {
      mockFirebaseAuth.currentUser = null;
      mockAuthState.currentUser = null;
    })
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

// Keep Chart.js canvases lightweight in jsdom
vi.mock('react-chartjs-2', () => ({
  Line: () => React.createElement('div', { 'data-testid': 'mock-line-chart' }),
  Bar: () => React.createElement('div', { 'data-testid': 'mock-bar-chart' }),
  Doughnut: () => React.createElement('div', { 'data-testid': 'mock-doughnut-chart' })
}));

import { App } from '../src/App';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { SessionService } from '../src/firebase/sessions';
import {
  enqueuePendingSession,
  getPendingSessions,
  getOutboxStorageKey
} from '../src/engine/sessionOutbox';

function renderApp() {
  return React.createElement(
    AccessibilityProvider,
    null,
    React.createElement(AudioProvider, null, React.createElement(App))
  );
}

function findButtonByText(rootEl, text) {
  return Array.from(rootEl.querySelectorAll('button')).find((b) =>
    b.textContent.includes(text)
  );
}

async function flushAsync(turns = 12) {
  if (typeof vi.dynamicImportSettled === 'function') {
    await act(async () => {
      await vi.dynamicImportSettled();
    });
  }
  for (let i = 0; i < turns; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

function makePayload(uid, sessionId, overrides = {}) {
  return {
    sessionId,
    userId: uid,
    uid,
    gameId: 'quickTap',
    gameName: 'Quick Tap',
    gameTitle: 'Quick Tap',
    score: 1200,
    correctResponses: 10,
    incorrectResponses: 0,
    accuracy: 100,
    averageReactionTime: 350,
    duration: 30,
    difficultyLevel: 1,
    nextRecommendedLevel: 2,
    completedAt: new Date().toISOString(),
    completionStatus: 'completed',
    ...overrides
  };
}

describe('P0 Fix — App-Level Outbox Sync Across Child & Caregiver Views', () => {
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

    mockFirebaseAuth.currentUser = { uid: 'fb_app_user_a' };
    mockAuthState.loading = false;
    mockAuthState.isFirebaseConfigured = true;
    mockAuthState.isDemoMode = false;
    mockAuthState.currentUser = {
      uid: 'fb_app_user_a',
      displayName: 'Alex',
      role: 'child',
      primaryRole: 'child',
      isDemo: false
    };
  });

  afterEach(async () => {
    vi.useRealTimers();
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('1 & 2. keeps auto-sync active in Caregiver Mode, excludes queued records from Caregiver KPIs until synced, then updates Caregiver Overview on online sync', async () => {
    const uid = 'fb_app_user_a';
    enqueuePendingSession(uid, makePayload(uid, 'sess_caregiver_sync_1'));

    const cloudSessionsByUid = { [uid]: [] };
    vi.spyOn(SessionService, 'getUserSessions').mockImplementation(async (u) => [
      ...(cloudSessionsByUid[u] || [])
    ]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});
    vi.spyOn(SessionService, 'getUserPreferences').mockResolvedValue(null);
    const saveSpy = vi
      .spyOn(SessionService, 'saveSession')
      // Initial auth check while offline fails
      .mockRejectedValueOnce(Object.assign(new Error('Offline'), { code: 'unavailable' }))
      // Subsequent online sync in Caregiver mode succeeds
      .mockImplementation(async (u, payload) => {
        if (!cloudSessionsByUid[u].some((s) => s.sessionId === payload.sessionId)) {
          cloudSessionsByUid[u].push(payload);
        }
        return payload;
      });

    vi.useFakeTimers();
    await act(async () => {
      root.render(renderApp());
    });
    await flushAsync();

    // Pending banner is visible in Child Mode and queue has 1 item
    expect(container.querySelector('[data-testid="pending-outbox-banner"]')).not.toBeNull();
    expect(getPendingSessions(uid).sessions).toHaveLength(1);

    // Switch to Caregiver Mode -> ChildView unmounts, CaregiverView mounts
    await act(async () => {
      findButtonByText(container, 'Caregiver').click();
    });
    await flushAsync();

    expect(container.textContent).toContain('Caregiver Overview');
    // Caregiver sees pending banner AND empty confirmed analytics (0 fabricated runs!)
    expect(container.querySelector('[data-testid="pending-outbox-banner"]')).not.toBeNull();
    expect(container.textContent).toContain('No Completed Sessions Yet');

    // Advance past backoff window and fire browser online event while CaregiverView is active
    vi.setSystemTime(Date.now() + 5000);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await flushAsync(10);

    // Synced while Caregiver View was active -> queue cleared, banner updated, Caregiver KPIs now show the confirmed session!
    expect(saveSpy).toHaveBeenCalledTimes(2);
    expect(saveSpy.mock.calls[1][1].sessionId).toBe('sess_caregiver_sync_1');
    expect(getPendingSessions(uid).sessions).toHaveLength(0);
    expect(container.querySelector('[data-testid="pending-outbox-banner"]')).toBeNull();
    expect(container.querySelector('[data-testid="outbox-success-banner"]')).not.toBeNull();
    expect(container.textContent).not.toContain('No Completed Sessions Yet');
    expect(container.textContent).toContain('Quick Tap');
  });

  it('3. switching Child -> Caregiver -> Child attaches zero duplicate online or visibility listeners and avoids redundant session reads', async () => {
    const getSessionsSpy = vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});
    vi.spyOn(SessionService, 'getUserPreferences').mockResolvedValue(null);

    const winAddSpy = vi.spyOn(window, 'addEventListener');
    const docAddSpy = vi.spyOn(document, 'addEventListener');

    await act(async () => {
      root.render(renderApp());
    });
    await flushAsync();

    expect(winAddSpy.mock.calls.filter((c) => c[0] === 'online')).toHaveLength(1);
    expect(docAddSpy.mock.calls.filter((c) => c[0] === 'visibilitychange')).toHaveLength(1);
    expect(getSessionsSpy).toHaveBeenCalledTimes(1);

    // Child -> Caregiver
    await act(async () => {
      findButtonByText(container, 'Caregiver').click();
    });
    await flushAsync();
    expect(getSessionsSpy).toHaveBeenCalledTimes(2); // 1 load for CaregiverView

    // Caregiver -> Child
    await act(async () => {
      findButtonByText(container, 'Child Mode').click();
    });
    await flushAsync();
    expect(getSessionsSpy).toHaveBeenCalledTimes(3); // 1 load for remounted ChildView

    // Still strictly 1 online + 1 visibilitychange listener attached at App level
    expect(winAddSpy.mock.calls.filter((c) => c[0] === 'online')).toHaveLength(1);
    expect(docAddSpy.mock.calls.filter((c) => c[0] === 'visibilitychange')).toHaveLength(1);
  });

  it('4. cleans up listeners on UID change and sign-out, preventing prior-account sync', async () => {
    vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});
    vi.spyOn(SessionService, 'getUserPreferences').mockResolvedValue(null);
    const saveSpy = vi.spyOn(SessionService, 'saveSession').mockResolvedValue(null);

    const winAddSpy = vi.spyOn(window, 'addEventListener');
    const winRemoveSpy = vi.spyOn(window, 'removeEventListener');
    const docAddSpy = vi.spyOn(document, 'addEventListener');
    const docRemoveSpy = vi.spyOn(document, 'removeEventListener');

    await act(async () => {
      root.render(renderApp());
    });
    await flushAsync();

    const firstOnlineHandler = winAddSpy.mock.calls.find((c) => c[0] === 'online')[1];
    const firstVisHandler = docAddSpy.mock.calls.find((c) => c[0] === 'visibilitychange')[1];

    // Switch UID A -> B
    mockFirebaseAuth.currentUser = { uid: 'fb_app_user_b' };
    mockAuthState.currentUser = {
      uid: 'fb_app_user_b',
      displayName: 'Maya',
      role: 'child',
      primaryRole: 'child',
      isDemo: false
    };
    await act(async () => {
      root.render(renderApp());
    });
    await flushAsync();

    expect(winRemoveSpy).toHaveBeenCalledWith('online', firstOnlineHandler);
    expect(docRemoveSpy).toHaveBeenCalledWith('visibilitychange', firstVisHandler);

    const secondOnlineHandler = winAddSpy.mock.calls.filter((c) => c[0] === 'online')[1][1];
    const secondVisHandler = docAddSpy.mock.calls.filter((c) => c[0] === 'visibilitychange')[1][1];

    // Sign out -> all listeners removed; enqueuing for A and firing online does nothing
    mockFirebaseAuth.currentUser = null;
    mockAuthState.currentUser = null;
    await act(async () => {
      root.render(renderApp());
    });
    await flushAsync();

    expect(winRemoveSpy).toHaveBeenCalledWith('online', secondOnlineHandler);
    expect(docRemoveSpy).toHaveBeenCalledWith('visibilitychange', secondVisHandler);

    enqueuePendingSession('fb_app_user_a', makePayload('fb_app_user_a', 'sess_after_logout'));
    window.dispatchEvent(new Event('online'));
    document.dispatchEvent(new Event('visibilitychange'));
    await flushAsync();

    expect(saveSpy).not.toHaveBeenCalled();
  });

  it('5. excludes Demo Mode users at App level across Child and Caregiver views', async () => {
    const demoUid = 'guest_app_demo';
    mockFirebaseAuth.currentUser = null;
    mockAuthState.isDemoMode = true;
    mockAuthState.currentUser = {
      uid: demoUid,
      displayName: 'Guest',
      role: 'child',
      primaryRole: 'child',
      isDemo: true
    };

    vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockResolvedValue({});
    vi.spyOn(SessionService, 'getUserPreferences').mockResolvedValue(null);
    const saveSpy = vi.spyOn(SessionService, 'saveSession').mockResolvedValue(null);

    const winAddSpy = vi.spyOn(window, 'addEventListener');
    const docAddSpy = vi.spyOn(document, 'addEventListener');

    await act(async () => {
      root.render(renderApp());
    });
    await flushAsync();

    expect(winAddSpy.mock.calls.filter((c) => c[0] === 'online')).toHaveLength(0);
    expect(docAddSpy.mock.calls.filter((c) => c[0] === 'visibilitychange')).toHaveLength(0);

    await act(async () => {
      findButtonByText(container, 'Caregiver').click();
    });
    await flushAsync();

    window.dispatchEvent(new Event('online'));
    document.dispatchEvent(new Event('visibilitychange'));
    await flushAsync();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem(getOutboxStorageKey(demoUid))).toBeNull();
  });
});
