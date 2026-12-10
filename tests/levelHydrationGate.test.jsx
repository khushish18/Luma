// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { mockFirebaseAuth, mockAuthState } = vi.hoisted(() => ({
  mockFirebaseAuth: {
    currentUser: { uid: 'fb_lvl_user_a' }
  },
  mockAuthState: {
    currentUser: {
      uid: 'fb_lvl_user_a',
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

// Mock all 8 game components to verify the exact level prop passed on launch
const launchedProps = [];
function makeMockGame(id) {
  return (props) => {
    launchedProps.push({ gameId: id, level: props.level });
    return React.createElement(
      'div',
      { 'data-testid': `launched-${id}`, 'data-level': String(props.level) },
      `Game ${id} Level ${props.level}`
    );
  };
}

vi.mock('../src/games/QuickTap', () => ({ QuickTap: makeMockGame('quickTap') }));
vi.mock('../src/games/GoNoGo', () => ({ GoNoGo: makeMockGame('goNoGo') }));
vi.mock('../src/games/PatternSequence', () => ({ PatternSequence: makeMockGame('patternSequence') }));
vi.mock('../src/games/MemoryMatch', () => ({ MemoryMatch: makeMockGame('memoryMatch') }));
vi.mock('../src/games/FocusTimer', () => ({ FocusTimer: makeMockGame('focusTimer') }));
vi.mock('../src/games/TrailTracker', () => ({ TrailTracker: makeMockGame('trailTracker') }));
vi.mock('../src/games/RuleSwitch', () => ({ RuleSwitch: makeMockGame('ruleSwitch') }));
vi.mock('../src/games/CalmMaze', () => ({ CalmMaze: makeMockGame('calmMaze') }));

import { ChildView } from '../src/dashboard/ChildView';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { SessionService } from '../src/firebase/sessions';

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

function findButtonByText(rootEl, text) {
  return Array.from(rootEl.querySelectorAll('button')).find((b) =>
    b.textContent.includes(text)
  );
}

async function flushAsync(turns = 6) {
  for (let i = 0; i < turns; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

describe('P1 Fix — Block Game Launch Until Saved Adaptive Levels Hydrate', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    launchedProps.length = 0;
    if (!window.matchMedia) {
      window.matchMedia = () => ({ matches: false });
    }
    if (!window.scrollTo) {
      window.scrollTo = () => {};
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    mockFirebaseAuth.currentUser = { uid: 'fb_lvl_user_a' };
    mockAuthState.currentUser = {
      uid: 'fb_lvl_user_a',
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

  it('1 & 2. blocks launch while Firebase levels are loading, then launches each of the 8 games at its hydrated clamped level (1–5)', async () => {
    let resolveLevels;
    const savedLevels = {
      focusTimer: 3,
      quickTap: 4,
      memoryMatch: 2,
      patternSequence: 5,
      goNoGo: 99, // clamps to 5
      trailTracker: 0, // clamps to 1
      ruleSwitch: 3,
      calmMaze: 4
    };

    vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLevels = resolve;
        })
    );

    await act(async () => {
      root.render(renderChildView());
    });

    // While loading: loading banner visible, Start Mission & Quick Tap card disabled, clicking does not launch
    expect(container.querySelector('[data-testid="levels-loading-banner"]')).not.toBeNull();
    const startBtnWhileLoading = findButtonByText(container, 'Loading Levels');
    const quickTapCardLoading = findButtonByText(container, 'Quick Tap');
    expect(startBtnWhileLoading.disabled).toBe(true);
    expect(quickTapCardLoading.disabled).toBe(true);

    await act(async () => {
      quickTapCardLoading.click();
    });
    expect(launchedProps).toHaveLength(0);

    // Resolve saved levels -> loading banner disappears and all 8 games receive their clamped saved levels
    await act(async () => {
      resolveLevels(savedLevels);
    });
    await flushAsync();

    expect(container.querySelector('[data-testid="levels-loading-banner"]')).toBeNull();

    const expectedPairs = [
      ['Focus Timer', 'focusTimer', 3],
      ['Quick Tap', 'quickTap', 4],
      ['Memory Match', 'memoryMatch', 2],
      ['Pattern Sequence', 'patternSequence', 5],
      ['Go / No-Go', 'goNoGo', 5],
      ['Trail Tracker', 'trailTracker', 1],
      ['Rule Switch', 'ruleSwitch', 3],
      ['Calm Maze', 'calmMaze', 4]
    ];

    const heroNextUpBtn = findButtonByText(container, 'Next Up!');
    expect(heroNextUpBtn.disabled).toBe(false);
    expect(heroNextUpBtn.textContent).toContain('Level 3');

    for (let idx = 0; idx < expectedPairs.length; idx += 1) {
      const [label, gameId, expectedLevel] = expectedPairs[idx];
      const libraryEl = container.querySelector('#activity-library');
      const cardBtn = findButtonByText(libraryEl, label);
      expect(cardBtn.disabled).toBe(false);
      expect(cardBtn.textContent).toContain(`Level ${expectedLevel} of 5`);

      await act(async () => {
        cardBtn.click();
      });
      const launchedEl = container.querySelector(`[data-testid="launched-${gameId}"]`);
      expect(launchedEl).not.toBeNull();
      expect(launchedEl.getAttribute('data-level')).toBe(String(expectedLevel));

      // Navigate back to Home via navNonce bump before testing next game
      await act(async () => {
        root.render(renderChildView({ navNonce: idx + 1 }));
      });
      await flushAsync();
    }
  });

  it('3. blocks launch and shows recoverable error + Retry button on level load failure, then succeeds on Retry without resetting saved levels', async () => {
    vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    const loadLevelsSpy = vi
      .spyOn(SessionService, 'loadUserGameLevels')
      .mockRejectedValueOnce(new Error('Cloud storage is currently unreachable.'))
      .mockResolvedValueOnce({ quickTap: 4 });

    await act(async () => {
      root.render(renderChildView());
    });
    await flushAsync();

    const errBanner = container.querySelector('[data-testid="levels-error-banner"]');
    expect(errBanner).not.toBeNull();
    expect(errBanner.textContent).toContain('Cloud storage is currently unreachable.');
    expect(findButtonByText(container, 'Quick Tap').disabled).toBe(true);

    // Click Retry Levels -> recovers cleanly and uses level 4
    await act(async () => {
      findButtonByText(errBanner, 'Retry Levels').click();
    });
    await flushAsync();

    expect(loadLevelsSpy).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[data-testid="levels-error-banner"]')).toBeNull();
    const quickTapCard = findButtonByText(container, 'Quick Tap');
    expect(quickTapCard.disabled).toBe(false);
    expect(quickTapCard.textContent).toContain('Level 4 of 5');

    await act(async () => {
      quickTapCard.click();
    });
    expect(container.querySelector('[data-testid="launched-quickTap"]').getAttribute('data-level')).toBe('4');
  });

  it('4. isolates account switching so User A late level hydration cannot overwrite User B levels', async () => {
    let resolveUserALevels;
    vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    vi.spyOn(SessionService, 'loadUserGameLevels').mockImplementation((uid) => {
      if (uid === 'fb_lvl_user_a') {
        return new Promise((resolve) => {
          resolveUserALevels = resolve;
        });
      }
      return Promise.resolve({ quickTap: 2 });
    });

    // Mount as User A (hydration still pending)
    await act(async () => {
      root.render(renderChildView());
    });
    expect(container.querySelector('[data-testid="levels-loading-banner"]')).not.toBeNull();

    // Switch immediately to User B before User A resolves
    mockFirebaseAuth.currentUser = { uid: 'fb_lvl_user_b' };
    mockAuthState.currentUser = {
      uid: 'fb_lvl_user_b',
      displayName: 'Maya',
      role: 'child',
      isDemo: false
    };
    await act(async () => {
      root.render(renderChildView({ navNonce: 1 }));
    });
    await flushAsync();

    expect(findButtonByText(container, 'Quick Tap').textContent).toContain('Level 2 of 5');

    // Late resolution of User A's stale promise (with level 5) MUST be discarded and never touch User B
    await act(async () => {
      resolveUserALevels({ quickTap: 5 });
    });
    await flushAsync();

    expect(findButtonByText(container, 'Quick Tap').textContent).toContain('Level 2 of 5');
    await act(async () => {
      findButtonByText(container, 'Quick Tap').click();
    });
    expect(container.querySelector('[data-testid="launched-quickTap"]').getAttribute('data-level')).toBe('2');
  });

  it('5. lets Demo Mode read local levels and launch immediately without waiting on Firebase', async () => {
    const demoUid = 'guest_demo_fast';
    localStorage.setItem(`focusnest_levels_${demoUid}`, JSON.stringify({ quickTap: 3 }));
    mockFirebaseAuth.currentUser = null;
    mockAuthState.isDemoMode = true;
    mockAuthState.currentUser = {
      uid: demoUid,
      displayName: 'Guest',
      role: 'child',
      isDemo: true
    };

    vi.spyOn(SessionService, 'getUserSessions').mockResolvedValue([]);
    // Even if async loadUserGameLevels hasn't settled yet, Demo Mode stays immediately playable
    vi.spyOn(SessionService, 'loadUserGameLevels').mockImplementation(() => new Promise(() => {}));

    await act(async () => {
      root.render(renderChildView());
    });

    expect(container.querySelector('[data-testid="levels-loading-banner"]')).toBeNull();
    const quickTapCard = findButtonByText(container, 'Quick Tap');
    expect(quickTapCard.disabled).toBe(false);
    expect(quickTapCard.textContent).toContain('Level 3 of 5');

    await act(async () => {
      quickTapCard.click();
    });
    expect(container.querySelector('[data-testid="launched-quickTap"]').getAttribute('data-level')).toBe('3');
  });
});
