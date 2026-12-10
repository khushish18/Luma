// @vitest-environment jsdom
import React, { act, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mockLogin = vi.fn(async () => {
  throw new Error('Invalid email or password. Please check your credentials and try again.');
});
const mockSignup = vi.fn(async () => {});

vi.mock('../src/context/AuthContext', () => ({
  AuthProvider: ({ children }) => React.createElement(React.Fragment, null, children),
  useAuth: () => ({
    currentUser: { uid: 'demo_a11y_user', displayName: 'Alex', role: 'child', isDemo: true },
    authMode: 'demo',
    isFirebaseMode: false,
    login: mockLogin,
    signup: mockSignup
  })
}));

vi.mock('react-chartjs-2', () => {
  const MockChart = (kind) => (props) =>
    React.createElement('canvas', {
      'data-chart-kind': kind,
      role: props.role,
      'aria-label': props['aria-label'],
      'data-y-tick-color': props.options?.scales?.y?.ticks?.color || '',
      'data-x-tick-color': props.options?.scales?.x?.ticks?.color || '',
      'data-legend-color': props.options?.plugins?.legend?.labels?.color || ''
    });

  return {
    Line: MockChart('line'),
    Bar: MockChart('bar'),
    Doughnut: MockChart('doughnut')
  };
});

import { GameShell } from '../src/games/GameShell';
import { CalmMaze } from '../src/games/CalmMaze';
import { SettingsModal } from '../src/components/SettingsModal';
import { ConsentModal } from '../src/vision/ConsentModal';
import { AuthScreen } from '../src/components/AuthScreen';
import {
  AccuracyTrendChart,
  ReactionTimeChart,
  WeeklyPatternChart,
  ErrorBreakdownChart,
  GameDistributionChart,
  DifficultyProgressionChart
} from '../src/dashboard/ChartComponents';
import { AccessibilityProvider, useAccessibility } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';

function withProviders(element) {
  return React.createElement(
    AccessibilityProvider,
    null,
    React.createElement(AudioProvider, null, element)
  );
}

function getFocusableInside(container) {
  return Array.from(
    container.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true');
}

describe('Accessibility and Keyboard Interaction Fixes', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    mockLogin.mockClear();
    mockSignup.mockClear();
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

  it('GameShell pause dialog traps Tab/Shift+Tab, moves initial focus, handles Escape, and restores trigger focus', async () => {
    function PauseHarness() {
      const [gameState, setGameState] = useState('playing');
      return React.createElement(
        GameShell,
        {
          title: 'Quick Tap',
          instruction: 'Tap targets calmly.',
          gameState,
          canPause: true,
          onPauseToggle: () =>
            setGameState((prev) => (prev === 'paused' ? 'playing' : 'paused')),
          onRestart: () => setGameState('playing'),
          onExit: () => setGameState('ready')
        },
        React.createElement('div', { 'data-testid': 'game-area' }, 'Active board')
      );
    }

    await act(async () => {
      root.render(withProviders(React.createElement(PauseHarness)));
    });

    const pauseBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Pause'
    );
    expect(pauseBtn).toBeTruthy();

    await act(async () => {
      pauseBtn.focus();
      pauseBtn.click();
    });

    const dialog = container.querySelector('[role="dialog"][aria-modal="true"]');
    expect(dialog).toBeTruthy();
    expect(document.activeElement).toBe(dialog);

    const focusables = getFocusableInside(dialog);
    expect(focusables.length).toBeGreaterThanOrEqual(2);
    const firstBtn = focusables[0];
    const lastBtn = focusables[focusables.length - 1];

    // Tab from last focusable wraps to first
    await act(async () => {
      lastBtn.focus();
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      );
    });
    expect(document.activeElement).toBe(firstBtn);

    // Shift+Tab from first focusable wraps to last
    await act(async () => {
      firstBtn.focus();
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Tab',
          shiftKey: true,
          bubbles: true,
          cancelable: true
        })
      );
    });
    expect(document.activeElement).toBe(lastBtn);

    // Escape resumes game and restores focus to Pause button
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      );
    });

    expect(container.querySelector('[role="dialog"][aria-modal="true"]')).toBeNull();
    expect(document.activeElement).toBe(pauseBtn);
  });

  it('SettingsModal traps focus, handles Escape, and restores focus to trigger button', async () => {
    function SettingsHarness() {
      const [isOpen, setIsOpen] = useState(false);
      const triggerRef = useRef(null);
      return React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            ref: triggerRef,
            type: 'button',
            'data-testid': 'open-settings',
            onClick: () => setIsOpen(true)
          },
          'Open Settings'
        ),
        React.createElement(SettingsModal, {
          isOpen,
          onClose: () => setIsOpen(false)
        })
      );
    }

    await act(async () => {
      root.render(withProviders(React.createElement(SettingsHarness)));
    });

    const trigger = container.querySelector('[data-testid="open-settings"]');
    await act(async () => {
      trigger.focus();
      trigger.click();
    });

    const dialog = container.querySelector('[role="dialog"][aria-modal="true"]');
    expect(dialog).toBeTruthy();
    expect(document.activeElement).toBe(dialog);

    const focusables = getFocusableInside(dialog);
    expect(focusables.length).toBeGreaterThan(2);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    await act(async () => {
      last.focus();
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      );
    });
    expect(document.activeElement).toBe(first);

    await act(async () => {
      first.focus();
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Tab',
          shiftKey: true,
          bubbles: true,
          cancelable: true
        })
      );
    });
    expect(document.activeElement).toBe(last);

    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      );
    });

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('ConsentModal traps focus, restores focus on close, and does not request camera on open', async () => {
    const getUserMediaSpy = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: getUserMediaSpy }
    });

    function ConsentHarness() {
      const [isOpen, setIsOpen] = useState(false);
      return React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            type: 'button',
            'data-testid': 'open-consent',
            onClick: () => setIsOpen(true)
          },
          'Open Consent'
        ),
        React.createElement(ConsentModal, {
          isOpen,
          onClose: () => setIsOpen(false),
          onEnableCamera: vi.fn()
        })
      );
    }

    await act(async () => {
      root.render(withProviders(React.createElement(ConsentHarness)));
    });

    const trigger = container.querySelector('[data-testid="open-consent"]');
    await act(async () => {
      trigger.focus();
      trigger.click();
    });

    expect(getUserMediaSpy).not.toHaveBeenCalled();

    const dialog = container.querySelector('[role="dialog"][aria-modal="true"]');
    expect(dialog).toBeTruthy();
    expect(document.activeElement).toBe(dialog);

    const focusables = getFocusableInside(dialog);
    expect(focusables.length).toBeGreaterThanOrEqual(3);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    await act(async () => {
      last.focus();
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      );
    });
    expect(document.activeElement).toBe(first);

    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      );
    });

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(getUserMediaSpy).not.toHaveBeenCalled();
  });

  it('CalmMaze disables Hint, maze cells, and D-pad controls (keyboard and pointer) while paused', async () => {
    await act(async () => {
      root.render(
        withProviders(
          React.createElement(CalmMaze, {
            level: 1,
            onComplete: vi.fn(),
            onExit: vi.fn()
          })
        )
      );
    });

    const startBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Start Calm Maze')
    );
    expect(startBtn).toBeTruthy();

    await act(async () => {
      startBtn.click();
    });

    const getHintBtn = () =>
      Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Hint')
      );
    const getDpadButtons = () =>
      ['Move up', 'Move left', 'Move down', 'Move right'].map((label) =>
        container.querySelector(`button[aria-label="${label}"]`)
      );
    const getMazeGridButtons = () =>
      Array.from(
        container.querySelectorAll(
          'button[aria-label="Open path"], button[aria-label="Goal star"], button[aria-label="Current position"], button[aria-label="Hedge wall"]'
        )
      );

    expect(getHintBtn().disabled).toBe(false);
    expect(getDpadButtons().every((b) => b && b.disabled === false)).toBe(true);
    expect(getMazeGridButtons().some((b) => b.disabled === false)).toBe(true);

    // Pause CalmMaze
    const pauseBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Pause'
    );
    expect(pauseBtn).toBeTruthy();
    await act(async () => {
      pauseBtn.click();
    });

    expect(getHintBtn().disabled).toBe(true);
    expect(getDpadButtons().every((b) => b && b.disabled === true)).toBe(true);
    expect(getMazeGridButtons().every((b) => b.disabled === true)).toBe(true);

    const getStepText = () =>
      container.textContent.match(/Steps:\s*\d+/)?.[0] || '';
    const stepsBeforePauseInputs = getStepText();

    // Try keyboard arrows + WASD + clicking Hint + clicking D-pad + clicking maze cell while paused
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }));
      getHintBtn().click();
      getDpadButtons().forEach((b) => b.click());
      getMazeGridButtons().forEach((b) => b.click());
    });

    expect(getStepText()).toBe(stepsBeforePauseInputs);
    expect(container.textContent).not.toContain('Follow the glowing path!');

    // Resume and verify Hint + D-pad are re-enabled
    const dialog = container.querySelector('[role="dialog"]');
    const resumeBtn = Array.from(dialog.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Resume')
    );
    await act(async () => {
      resumeBtn.click();
    });

    expect(getHintBtn().disabled).toBe(false);
    expect(getDpadButtons().every((b) => b && b.disabled === false)).toBe(true);
  });

  it('ChartComponents render accessible roles, descriptive labels, sr-only summaries, and high-contrast colors', async () => {
    const sampleSessions = [
      {
        sessionId: 'c1',
        gameId: 'quickTap',
        timestamp: 1710000000000,
        completedAt: 1710000000000,
        accuracy: 80,
        averageReactionTime: 420,
        duration: 45,
        difficultyLevel: 2,
        commissionErrors: 1,
        omissionErrors: 2,
        completionStatus: 'completed'
      },
      {
        sessionId: 'c2',
        gameId: 'goNoGo',
        timestamp: 1710086400000,
        completedAt: 1710086400000,
        accuracy: 92,
        averageReactionTime: 360,
        duration: 60,
        difficultyLevel: 3,
        commissionErrors: 0,
        omissionErrors: 1,
        completionStatus: 'completed'
      }
    ];

    function ChartsHarness() {
      const { highContrast, setHighContrast } = useAccessibility();
      return React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            type: 'button',
            'data-testid': 'toggle-contrast',
            onClick: () => setHighContrast(!highContrast)
          },
          'Toggle Contrast'
        ),
        React.createElement(AccuracyTrendChart, { sessions: sampleSessions }),
        React.createElement(ReactionTimeChart, { sessions: sampleSessions }),
        React.createElement(WeeklyPatternChart, { sessions: sampleSessions }),
        React.createElement(ErrorBreakdownChart, { sessions: sampleSessions }),
        React.createElement(GameDistributionChart, { sessions: sampleSessions }),
        React.createElement(DifficultyProgressionChart, { sessions: sampleSessions })
      );
    }

    await act(async () => {
      root.render(withProviders(React.createElement(ChartsHarness)));
    });

    const canvases = Array.from(container.querySelectorAll('canvas[role="img"]'));
    expect(canvases).toHaveLength(6);
    canvases.forEach((canvas) => {
      expect(canvas.getAttribute('aria-label')).toBeTruthy();
    });

    const srSummaries = Array.from(container.querySelectorAll('p.sr-only'));
    expect(srSummaries).toHaveLength(6);
    expect(srSummaries.map((p) => p.textContent).join(' ')).toContain('averaging 86%');
    expect(srSummaries.map((p) => p.textContent).join(' ')).toContain('390 milliseconds');

    const accuracyCanvas = container.querySelector('[data-chart-kind="line"]');
    expect(accuracyCanvas.getAttribute('data-y-tick-color')).toBe('#51587A');

    const toggleContrastBtn = container.querySelector('[data-testid="toggle-contrast"]');
    await act(async () => {
      toggleContrastBtn.click();
    });

    expect(
      container.querySelector('[data-chart-kind="line"]').getAttribute('data-y-tick-color')
    ).toBe('#161933');
    expect(
      container.querySelector('[data-chart-kind="doughnut"]').getAttribute('data-legend-color')
    ).toBe('#111322');
  });

  it('AuthScreen exposes authentication errors inside a role="alert" region', async () => {
    await act(async () => {
      root.render(
        withProviders(
          React.createElement(AuthScreen, {
            onStartDemo: vi.fn()
          })
        )
      );
    });

    const emailInput = container.querySelector('#auth-email');
    const passwordInput = container.querySelector('#auth-password');
    const form = container.querySelector('form');
    expect(emailInput).toBeTruthy();
    expect(passwordInput).toBeTruthy();
    expect(form).toBeTruthy();

    await act(async () => {
      const nativeSetter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      ).set;
      nativeSetter.call(emailInput, 'parent@example.com');
      emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      nativeSetter.call(passwordInput, 'wrongpass');
      passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    const alertEl = container.querySelector('[role="alert"]');
    expect(alertEl).toBeTruthy();
    expect(alertEl.textContent).toContain('Invalid email or password');
  });
});
