// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Required by React 18 act() in jsdom
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Mock AuthContext so we can test UID switches cleanly inside ChildView
const mockAuthState = {
  currentUser: { uid: 'demo_dom_user_a', displayName: 'Alex', role: 'child', isDemo: true }
};

vi.mock('../src/context/AuthContext', () => ({
  AuthProvider: ({ children }) => React.createElement(React.Fragment, null, children),
  useAuth: () => mockAuthState
}));

// Mock QuickTap inside ChildView test so each completed run produces a fresh sessionId
let mockQuickTapSeq = 0;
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
              sessionId: `sess_dom_${++mockQuickTapSeq}`,
              gameId: 'quickTap',
              level: 1,
              score: 1100,
              correctResponses: 10,
              incorrectResponses: 0,
              accuracy: 100,
              averageReactionTime: 350,
              duration: 30,
              completionStatus: 'completed'
            })
        },
        'Finish Mock Game'
      ),
      React.createElement('button', { type: 'button', onClick: onExit }, 'Exit Mock Game')
    )
}));

import { SessionSummaryModal } from '../src/components/SessionSummaryModal';
import { ChildView } from '../src/dashboard/ChildView';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { SessionService } from '../src/firebase/sessions';

function renderIntoDom(container, element) {
  return React.createElement(
    AccessibilityProvider,
    null,
    React.createElement(AudioProvider, null, element)
  );
}

function findButtonByText(rootEl, text) {
  return Array.from(rootEl.querySelectorAll('button')).find((b) =>
    b.textContent.includes(text)
  );
}

describe('Phase 1B — Real DOM Modal Accessibility, Discard Protection & ChildView Recovery', () => {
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
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mockAuthState.currentUser = {
      uid: 'demo_dom_user_a',
      displayName: 'Alex',
      role: 'child',
      isDemo: true
    };
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  const sampleSummary = {
    gameId: 'quickTap',
    gameName: 'Quick Tap',
    gameTitle: 'Quick Tap (Visual Attention)',
    headline: 'Superstar Focus! Outstanding Precision!',
    score: 1100,
    starsEarned: 3,
    accuracy: 100,
    correctResponses: 10,
    incorrectResponses: 0,
    averageReactionTime: 350,
    currentLevel: 1,
    nextRecommendedLevel: 2,
    duration: 30,
    observations: ['Quick response pace: Average reaction time of 350ms.'],
    recommendedNextActivity: 'Try Go / No-Go next.'
  };

  it('moves focus on open, traps Tab inside modal, handles Escape safely, and restores focus on close', async () => {
    const onReturnHome = vi.fn();
    const onPlayAgain = vi.fn();

    function ModalHarness() {
      const [open, setOpen] = React.useState(false);
      const [status, setStatus] = React.useState('saved');
      return React.createElement(
        'div',
        null,
        React.createElement(
          'button',
          {
            type: 'button',
            id: 'outside-trigger',
            onClick: () => setOpen(true)
          },
          'Open Summary'
        ),
        React.createElement(
          'button',
          { type: 'button', id: 'outside-other' },
          'Outside Button'
        ),
        React.createElement(
          'button',
          { type: 'button', id: 'mark-failed', onClick: () => setStatus('failed') },
          'Set Failed'
        ),
        React.createElement(SessionSummaryModal, {
          isOpen: open,
          summary: sampleSummary,
          levelChange: 'increased',
          saveStatus: status,
          saveError: status === 'failed' ? 'Offline' : '',
          onRetrySave: () => {},
          onReturnHome: () => {
            onReturnHome();
            setOpen(false);
          },
          onPlayAgain
        })
      );
    }

    await act(async () => {
      root.render(renderIntoDom(container, React.createElement(ModalHarness)));
    });

    const trigger = container.querySelector('#outside-trigger');
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    // Open modal -> focus moves inside dialog
    await act(async () => {
      trigger.click();
    });
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);

    // Tab wraps around inside dialog without escaping to #outside-other
    const focusables = Array.from(dialog.querySelectorAll('button:not([disabled])'));
    const firstBtn = focusables[0];
    const lastBtn = focusables[focusables.length - 1];

    lastBtn.focus();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(document.activeElement).toBe(firstBtn);

    firstBtn.focus();
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true })
      );
    });
    expect(document.activeElement).toBe(lastBtn);

    // Escape closes when saved and restores focus back to trigger
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onReturnHome).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // Now test Escape when saveStatus === 'failed': shows confirmation instead of closing
    await act(async () => {
      container.querySelector('#mark-failed').click();
      trigger.click();
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('[role="alertdialog"]')).toBeTruthy();
    expect(onReturnHome).toHaveBeenCalledTimes(1); // Not closed!

    // Second Escape cancels discard confirmation and keeps modal open
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(container.querySelector('[role="dialog"]')).toBeTruthy();
  });

  it('requires confirmation before discarding on Home/Play Again and moves focus on Retry Save success', async () => {
    const onReturnHome = vi.fn();
    const onPlayAgain = vi.fn();

    function RetryFocusHarness() {
      const [status, setStatus] = React.useState('failed');
      const [recovered, setRecovered] = React.useState(false);

      return React.createElement(SessionSummaryModal, {
        isOpen: true,
        summary: sampleSummary,
        levelChange: 'increased',
        saveStatus: status,
        saveError: status === 'failed' ? 'Connection interrupted' : '',
        retrySucceeded: recovered,
        onRetrySave: () => {
          setStatus('saved');
          setRecovered(true);
        },
        onReturnHome,
        onPlayAgain
      });
    }

    await act(async () => {
      root.render(renderIntoDom(container, React.createElement(RetryFocusHarness)));
    });

    // Clicking Home while unsaved opens confirmation without calling onReturnHome
    const homeBtn = findButtonByText(container, 'Home');
    await act(async () => {
      homeBtn.click();
    });
    expect(onReturnHome).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Leave Without Saving?');

    // Clicking Stay Here keeps modal on failed state
    await act(async () => {
      findButtonByText(container, 'Stay Here').click();
    });
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();

    // Clicking Play Again while unsaved also requires confirmation; Discard & Continue proceeds
    await act(async () => {
      findButtonByText(container, 'Play Again').click();
    });
    expect(onPlayAgain).not.toHaveBeenCalled();
    await act(async () => {
      findButtonByText(container, 'Discard & Continue').click();
    });
    expect(onPlayAgain).toHaveBeenCalledTimes(1);

    // Re-mount cleanly to test Retry Save focus movement when Retry Save button unmounts
    await act(async () => {
      root.render(renderIntoDom(container, React.createElement(RetryFocusHarness)));
    });
    const retryBtn = findButtonByText(container, 'Retry Save');
    retryBtn.focus();
    expect(document.activeElement).toBe(retryBtn);

    await act(async () => {
      retryBtn.click();
    });

    const confirmationStatus = container.querySelector('[role="status"]');
    expect(confirmationStatus).toBeTruthy();
    expect(confirmationStatus.textContent).toContain('Session saved!');
    // Focus moved cleanly off body onto the confirmation message
    expect(document.activeElement).toBe(confirmationStatus);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('clears stale storageNotice on discard and resets pending saves safely on UID change in ChildView', async () => {
    const saveSpy = vi
      .spyOn(SessionService, 'saveSession')
      .mockRejectedValue(new Error('Simulated offline failure'));

    await act(async () => {
      root.render(
        renderIntoDom(
          container,
          React.createElement(ChildView, {
            activeSection: 'home',
            navNonce: 0,
            onChangeSection: () => {}
          })
        )
      );
    });

    // Wait for initial refreshSessions effect to finish, then launch Quick Tap (mocked)
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    const quickTapCardBtn = findButtonByText(container, 'Quick Tap');
    await act(async () => {
      quickTapCardBtn.click();
    });

    const finishBtn = findButtonByText(container, 'Finish Mock Game');
    await act(async () => {
      finishBtn.click();
    });

    // Wait for async saveCompletedSessionFlow to settle
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Session Not Saved Yet');
    expect(container.textContent).toContain('Retry Save');

    // Click Home -> confirm discard -> no stale storageNotice banner remains on Home
    await act(async () => {
      findButtonByText(container, 'Home').click();
    });
    await act(async () => {
      findButtonByText(container, 'Discard & Continue').click();
    });

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.textContent).not.toContain('Simulated offline failure');
    expect(container.querySelector('[role="alert"]')).toBeNull();

    // Now start another failed save for User A, then switch UID to User B
    await act(async () => {
      findButtonByText(container, 'Quick Tap').click();
    });
    await act(async () => {
      findButtonByText(container, 'Finish Mock Game').click();
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(container.textContent).toContain('Session Not Saved Yet');

    // Switch authenticated user to User B and re-render ChildView
    mockAuthState.currentUser = {
      uid: 'demo_dom_user_b',
      displayName: 'Maya',
      role: 'child',
      isDemo: true
    };
    await act(async () => {
      root.render(
        renderIntoDom(
          container,
          React.createElement(ChildView, {
            activeSection: 'home',
            navNonce: 1,
            onChangeSection: () => {}
          })
        )
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    // User A's unsaved modal, pending session, and error notice are completely gone for User B
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).not.toContain('Simulated offline failure');
  });
});
