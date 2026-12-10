// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { mockFirebaseAuth, mockAuthState, mockExportPdf } = vi.hoisted(() => ({
  mockFirebaseAuth: {
    currentUser: { uid: 'demo_perf_user' }
  },
  mockAuthState: {
    currentUser: {
      uid: 'demo_perf_user',
      displayName: 'Alex',
      role: 'child',
      primaryRole: 'child',
      isDemo: true
    },
    loading: false,
    isFirebaseConfigured: false,
    isDemoMode: true,
    login: vi.fn(),
    register: vi.fn(),
    guestLogin: vi.fn(),
    switchRole: vi.fn(),
    logout: vi.fn()
  },
  mockExportPdf: vi.fn(() => ({ ok: true, fileName: 'luma-report.pdf' }))
}));

vi.mock('../src/context/AuthContext', () => ({
  AuthProvider: ({ children }) => React.createElement(React.Fragment, null, children),
  useAuth: () => mockAuthState
}));

vi.mock('../src/dashboard/WeeklyReportPdf', () => ({
  exportCaregiverReportPdf: mockExportPdf
}));

vi.mock('react-chartjs-2', () => ({
  Line: (props) =>
    React.createElement('canvas', {
      'data-testid': 'lazy-line-chart',
      role: props.role,
      'aria-label': props['aria-label']
    }),
  Bar: (props) =>
    React.createElement('canvas', {
      'data-testid': 'lazy-bar-chart',
      role: props.role,
      'aria-label': props['aria-label']
    }),
  Doughnut: (props) =>
    React.createElement('canvas', {
      'data-testid': 'lazy-doughnut-chart',
      role: props.role,
      'aria-label': props['aria-label']
    })
}));

import { App } from '../src/App';
import { ChildView } from '../src/dashboard/ChildView';
import { LazyBoundary, lazyComponent } from '../src/components/LazyBoundary';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { SessionService } from '../src/firebase/sessions';

function withProviders(element) {
  return React.createElement(
    AccessibilityProvider,
    null,
    React.createElement(AudioProvider, null, element)
  );
}

async function flushLazy(turns = 10) {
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

function findButtonByText(rootEl, text) {
  return Array.from(rootEl.querySelectorAll('button')).find((b) =>
    b.textContent.includes(text)
  );
}

describe('Performance Optimization — Phase 1 (Lazy Loading & Assets)', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    mockExportPdf.mockClear();
    mockExportPdf.mockReturnValue({ ok: true, fileName: 'luma-report.pdf' });
    if (!window.matchMedia) {
      window.matchMedia = () => ({ matches: false });
    }
    if (!window.scrollTo) {
      window.scrollTo = () => {};
    }
    mockAuthState.currentUser = {
      uid: 'demo_perf_user',
      displayName: 'Alex',
      role: 'child',
      primaryRole: 'child',
      isDemo: true
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('renders Child App initially and uses the verified optimized hero image while preserving the original asset', async () => {
    await act(async () => {
      root.render(withProviders(React.createElement(App)));
    });
    await flushLazy();

    const heroImg = container.querySelector('img[alt*="sunlit wooden learning desk"]');
    expect(heroImg).not.toBeNull();
    expect(heroImg.getAttribute('src')).toBe('/images/luma-hero-desk-optimized.jpg');
    expect(heroImg.getAttribute('width')).toBe('880');
    expect(heroImg.getAttribute('height')).toBe('590');

    // Original hero image remains preserved on disk while optimized version is smaller
    const origPath = path.resolve(process.cwd(), 'public/images/luma-hero-desk.jpg');
    const optPath = path.resolve(process.cwd(), 'public/images/luma-hero-desk-optimized.jpg');
    expect(fs.existsSync(origPath)).toBe(true);
    expect(fs.existsSync(optPath)).toBe(true);
    expect(fs.statSync(optPath).size).toBeLessThan(fs.statSync(origPath).size);
  });

  it('lazy-loads all 8 game screens on demand while preserving game navigation', async () => {
    const gamesToCheck = [
      ['Quick Tap', 'Start Quick Tap'],
      ['Go / No-Go', 'Start Go / No-Go'],
      ['Pattern Sequence', 'Start Pattern Sequence'],
      ['Memory Match', 'Start Memory Match'],
      ['Focus Timer', 'Begin Focus Timer'],
      ['Trail Tracker', 'Start Trail Tracker'],
      ['Rule Switch', 'Start Rule Switch'],
      ['Calm Maze', 'Start Calm Maze']
    ];

    for (let i = 0; i < gamesToCheck.length; i += 1) {
      const [cardLabel, expectedHeading] = gamesToCheck[i];
      await act(async () => {
        root.render(
          withProviders(
            React.createElement(ChildView, {
              activeSection: 'home',
              navNonce: i,
              onChangeSection: () => {},
              onTodayStatsChange: () => {}
            })
          )
        );
      });
      await flushLazy();

      const library = container.querySelector('#activity-library');
      const cardBtn = findButtonByText(library, cardLabel);
      expect(cardBtn).toBeTruthy();

      await act(async () => {
        cardBtn.click();
      });
      await flushLazy();

      expect(container.textContent).toContain(expectedHeading);
    }
  });

  it('lazy-loads ChildProgressCharts only when Progress has completed sessions', async () => {
    await SessionService.saveSession('demo_perf_user', {
      sessionId: 'perf_prog_1',
      gameId: 'quickTap',
      score: 900,
      accuracy: 90,
      averageReactionTime: 400,
      duration: 45,
      completionStatus: 'completed'
    });
    await SessionService.saveSession('demo_perf_user', {
      sessionId: 'perf_prog_2',
      gameId: 'goNoGo',
      score: 800,
      accuracy: 85,
      averageReactionTime: 420,
      duration: 45,
      completionStatus: 'completed'
    });

    await act(async () => {
      root.render(
        withProviders(
          React.createElement(ChildView, {
            activeSection: 'progress',
            navNonce: 1,
            onChangeSection: () => {},
            onTodayStatsChange: () => {}
          })
        )
      );
    });
    await flushLazy();

    expect(container.textContent).toContain('Your Progress');
    expect(container.querySelector('[data-testid="lazy-bar-chart"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="lazy-line-chart"]')).not.toBeNull();
  });

  it('lazy-loads CaregiverView, charts, AI Coach tab, and on-demand PDF export', async () => {
    await SessionService.saveSession('demo_perf_user', {
      sessionId: 'perf_cg_1',
      gameId: 'quickTap',
      score: 950,
      accuracy: 92,
      averageReactionTime: 380,
      duration: 60,
      completionStatus: 'completed'
    });
    await SessionService.saveSession('demo_perf_user', {
      sessionId: 'perf_cg_2',
      gameId: 'goNoGo',
      score: 880,
      accuracy: 88,
      averageReactionTime: 410,
      duration: 60,
      completionStatus: 'completed'
    });

    await act(async () => {
      root.render(withProviders(React.createElement(App)));
    });
    await flushLazy();

    // Switch to Caregiver view on demand
    const caregiverBtn = findButtonByText(container, 'Caregiver');
    expect(caregiverBtn).toBeTruthy();

    await act(async () => {
      caregiverBtn.click();
    });
    await flushLazy();

    expect(container.textContent).toContain('Caregiver Overview');
    expect(container.querySelector('[data-testid="lazy-bar-chart"]')).not.toBeNull();

    // PDF module was not invoked until Export PDF click
    expect(mockExportPdf).not.toHaveBeenCalled();

    const exportBtn = findButtonByText(container, 'Export PDF');
    expect(exportBtn).toBeTruthy();
    await act(async () => {
      exportBtn.click();
    });
    await flushLazy();

    expect(mockExportPdf).toHaveBeenCalledTimes(1);

    // Switch to Luma AI Coach tab -> lazy-loads AiCoachSection
    const coachTab = findButtonByText(container, 'Luma AI Coach');
    expect(coachTab).toBeTruthy();
    await act(async () => {
      coachTab.click();
    });
    await flushLazy();

    expect(container.textContent).toContain('Rule-Based Practice Summary (Non-AI)');
  });

  it('renders warm loading fallback and error fallback with working Try Again recovery for failed lazy imports', async () => {
    const consoleErrSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    let resolvePending;
    let shouldFail = true;
    const RetryableView = lazyComponent(() => {
      if (shouldFail) {
        shouldFail = false;
        return Promise.reject(new Error('Simulated offline chunk error'));
      }
      return new Promise((resolve) => {
        resolvePending = resolve;
      });
    });

    const onBack = vi.fn();

    await act(async () => {
      root.render(
        withProviders(
          React.createElement(
            LazyBoundary,
            {
              boundaryKey: 'test-lazy',
              loadingTitle: 'Preparing calm view...',
              errorTitle: 'Could not load calm view',
              onBack
            },
            React.createElement(RetryableView)
          )
        )
      );
    });
    await flushLazy();

    const alertEl = container.querySelector('[role="alert"]');
    expect(alertEl).not.toBeNull();
    expect(alertEl.textContent).toContain('Could not load calm view');

    const backBtn = findButtonByText(container, 'Back to Home');
    expect(backBtn).toBeTruthy();
    await act(async () => {
      backBtn.click();
    });
    expect(onBack).toHaveBeenCalledTimes(1);

    // Clicking Try Again retries the failed loader -> shows loading fallback -> resolves cleanly
    const retryBtn = findButtonByText(container, 'Try Again');
    expect(retryBtn).toBeTruthy();
    await act(async () => {
      retryBtn.click();
    });
    await flushLazy(4);

    const statusEl = container.querySelector('[role="status"]');
    expect(statusEl).not.toBeNull();
    expect(statusEl.textContent).toContain('Preparing calm view...');

    await act(async () => {
      resolvePending({
        default: () => React.createElement('div', { 'data-testid': 'recovered-view' }, 'Loaded cleanly!')
      });
    });
    await flushLazy();

    expect(container.querySelector('[data-testid="recovered-view"]')).not.toBeNull();
    expect(container.textContent).toContain('Loaded cleanly!');
    consoleErrSpy.mockRestore();
  });
});
