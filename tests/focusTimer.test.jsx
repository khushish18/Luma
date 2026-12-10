// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

import { FocusTimer, INTERVAL_COMPLETION_BONUS } from '../src/games/FocusTimer';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { AuthProvider } from '../src/context/AuthContext';
import { saveCompletedSessionFlow } from '../src/engine/sessionPersistence';
import { SessionService } from '../src/firebase/sessions';
import * as adaptiveEngine from '../src/engine/adaptiveEngine';

function renderFocusTimer(props = {}) {
  return React.createElement(
    AuthProvider,
    null,
    React.createElement(
      AccessibilityProvider,
      null,
      React.createElement(
        AudioProvider,
        null,
        React.createElement(FocusTimer, {
          level: 1,
          onComplete: () => {},
          onExit: () => {},
          ...props
        })
      )
    )
  );
}

function findButtonByText(rootEl, text) {
  return Array.from(rootEl.querySelectorAll('button')).find((b) =>
    b.textContent.includes(text)
  );
}

describe('P1 Fix — Focus Timer Checkpoint Accuracy, Scoring & Resume State', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    if (!window.matchMedia) {
      window.matchMedia = () => ({ matches: false });
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    vi.useRealTimers();
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('1. scores a completed Level 1 session with 1 tapped checkpoint accurately (1/0, 100%, +bonus, non-RT)', async () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    await act(async () => {
      root.render(renderFocusTimer({ level: 1, onComplete }));
    });

    await act(async () => {
      findButtonByText(container, 'Begin Focus Timer').click();
    });

    // Advance 30s -> checkpoint button appears
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    const confirmBtn = findButtonByText(container, 'Tap to confirm focus');
    expect(confirmBtn).toBeTruthy();

    await act(async () => {
      confirmBtn.click();
    });

    // Finish remaining 30s
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.correctResponses).toBe(1);
    expect(result.incorrectResponses).toBe(0);
    expect(result.omissionErrors).toBe(0);
    expect(result.accuracy).toBe(100);
    expect(result.score).toBe(125 + INTERVAL_COMPLETION_BONUS);
    expect(result.averageReactionTime).toBeNull();
    expect(result.gameSpecificMetrics).toEqual({ completedIntervals: 1, checkIns: 1 });
  });

  it('2. does NOT call recordHit on completion when the final checkpoint is missed (0/1, 0%, 1 omission)', async () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    await act(async () => {
      root.render(renderFocusTimer({ level: 1, onComplete }));
    });

    await act(async () => {
      findButtonByText(container, 'Begin Focus Timer').click();
    });

    // Advance full 60s without tapping the checkpoint
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.correctResponses).toBe(0);
    expect(result.incorrectResponses).toBe(1);
    expect(result.omissionErrors).toBe(1);
    expect(result.accuracy).toBe(0);
    // Interval completion still awards completion bonus independently of missed check-in
    expect(result.score).toBe(INTERVAL_COMPLETION_BONUS);
    expect(result.averageReactionTime).toBeNull();
    expect(result.gameSpecificMetrics).toEqual({ completedIntervals: 1, checkIns: 0 });
  });

  it('3. uses checkpointsDoneRef on resume so Level 1 does not schedule an extra checkpoint and Level 2 schedules checkpoint #2 cleanly', async () => {
    vi.useFakeTimers();
    const onComplete = vi.fn();

    await act(async () => {
      root.render(renderFocusTimer({ level: 1, onComplete }));
    });

    await act(async () => {
      findButtonByText(container, 'Begin Focus Timer').click();
    });

    // Tap checkpoint at 30s, immediately Pause, then Resume
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    await act(async () => {
      findButtonByText(container, 'Tap to confirm focus').click();
      findButtonByText(container, 'Pause').click();
    });
    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    await act(async () => {
      findButtonByText(container, 'Resume').click();
    });

    // During remaining 30s, NO duplicate checkpoint should appear
    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    expect(findButtonByText(container, 'Tap to confirm focus')).toBeUndefined();

    await act(async () => {
      vi.advanceTimersByTime(15_000);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete.mock.calls[0][0]).toMatchObject({
      correctResponses: 1,
      incorrectResponses: 0,
      omissionErrors: 0,
      accuracy: 100,
      gameSpecificMetrics: { completedIntervals: 1, checkIns: 1 }
    });

    // Verify Level 2 (120s, 2 checkpoints) schedules checkpoint #2 after pause/resume
    const onCompleteLvl2 = vi.fn();
    await act(async () => {
      root.render(renderFocusTimer({ level: 2, onComplete: onCompleteLvl2 }));
    });
    await act(async () => {
      findButtonByText(container, 'Begin Focus Timer').click();
    });

    // Level 2 checkpoint #1 appears at floor(120/3) = 40s
    await act(async () => {
      vi.advanceTimersByTime(40_000);
    });
    await act(async () => {
      findButtonByText(container, 'Tap to confirm focus').click();
      findButtonByText(container, 'Pause').click();
    });
    await act(async () => {
      findButtonByText(container, 'Resume').click();
    });

    // Checkpoint #2 appears 40s into remaining 80s (at t=80s active)
    await act(async () => {
      vi.advanceTimersByTime(40_000);
    });
    const secondConfirm = findButtonByText(container, 'Tap to confirm focus');
    expect(secondConfirm).toBeTruthy();
    await act(async () => {
      secondConfirm.click();
    });

    await act(async () => {
      vi.advanceTimersByTime(40_000);
    });
    expect(onCompleteLvl2).toHaveBeenCalledTimes(1);
    expect(onCompleteLvl2.mock.calls[0][0]).toMatchObject({
      correctResponses: 2,
      incorrectResponses: 0,
      omissionErrors: 0,
      accuracy: 100,
      gameSpecificMetrics: { completedIntervals: 1, checkIns: 2 }
    });
  });

  it('4. freezes countdown while paused, avoids double-counting active checkpoints, and excludes paused time from duration', async () => {
    vi.useFakeTimers();
    let fakePerfMs = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => fakePerfMs);
    const advanceBoth = async (ms) => {
      fakePerfMs += ms;
      await act(async () => {
        vi.advanceTimersByTime(ms);
      });
    };
    const onComplete = vi.fn();

    await act(async () => {
      root.render(renderFocusTimer({ level: 1, onComplete }));
    });

    await act(async () => {
      findButtonByText(container, 'Begin Focus Timer').click();
    });

    // Advance 30s until checkpoint appears, then pause with checkpoint active for 45s
    await advanceBoth(30_000);
    expect(findButtonByText(container, 'Tap to confirm focus')).toBeTruthy();

    await act(async () => {
      findButtonByText(container, 'Pause').click();
    });
    await advanceBoth(45_000);

    // Timer must still not have finished during 45s pause
    expect(onComplete).not.toHaveBeenCalled();

    await act(async () => {
      findButtonByText(container, 'Resume').click();
    });

    // Tap the active checkpoint after resume, then complete remaining 30s
    await act(async () => {
      findButtonByText(container, 'Tap to confirm focus').click();
    });
    await advanceBoth(30_000);

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.correctResponses).toBe(1);
    expect(result.omissionErrors).toBe(0);
    expect(result.accuracy).toBe(100);
    expect(result.duration).toBe(60);
  });

  it('5. handles zero-checkpoint configuration safely without NaN, infinite values, or fake check-in hits', async () => {
    vi.useFakeTimers();
    const origGetConfig = adaptiveEngine.getGameConfig;
    vi.spyOn(adaptiveEngine, 'getGameConfig').mockImplementation((gameId, lvl) => {
      if (gameId === 'focusTimer') {
        return { durationMinutes: 1, breathPacingSeconds: 5, checkpointPrompts: 0 };
      }
      return origGetConfig(gameId, lvl);
    });

    const onComplete = vi.fn();
    await act(async () => {
      root.render(renderFocusTimer({ level: 1, onComplete }));
    });

    await act(async () => {
      findButtonByText(container, 'Begin Focus Timer').click();
    });

    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(findButtonByText(container, 'Tap to confirm focus')).toBeUndefined();

    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.correctResponses).toBe(0);
    expect(result.incorrectResponses).toBe(0);
    expect(result.omissionErrors).toBe(0);
    expect(result.accuracy).toBe(0);
    expect(Number.isFinite(result.accuracy)).toBe(true);
    expect(result.score).toBe(INTERVAL_COMPLETION_BONUS);
    expect(result.averageReactionTime).toBeNull();
    expect(result.gameSpecificMetrics).toEqual({ completedIntervals: 1, checkIns: 0 });
  });

  it('6. invokes onComplete and persists through saveCompletedSessionFlow exactly once', async () => {
    vi.useFakeTimers();
    const uid = 'demo_focus_persist_1';
    const syncedIds = new Set();
    const saveSpy = vi.spyOn(SessionService, 'saveSession');

    let flowPromise = null;
    await act(async () => {
      root.render(
        renderFocusTimer({
          level: 1,
          onComplete: (raw) => {
            flowPromise = saveCompletedSessionFlow({
              uid,
              rawMetrics: raw,
              gameTitle: 'Focus Timer',
              currentLevel: 1,
              cachedSessions: [],
              syncedSessionIds: syncedIds,
              sessionService: SessionService
            });
          }
        })
      );
    });

    await act(async () => {
      findButtonByText(container, 'Begin Focus Timer').click();
    });
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    await act(async () => {
      findButtonByText(container, 'Tap to confirm focus').click();
    });
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });

    const saveResult = await flowPromise;
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(saveResult.saveStatus).toBe('saved');
    expect(saveResult.savedSession.correctResponses).toBe(1);
    expect(saveResult.savedSession.incorrectResponses).toBe(0);
    expect(saveResult.savedSession.accuracy).toBe(100);
    expect(saveResult.savedSession.averageReactionTime).toBeNull();
    expect(await SessionService.getUserSessions(uid)).toHaveLength(1);
  });
});
