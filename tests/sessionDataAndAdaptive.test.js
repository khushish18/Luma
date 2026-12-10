import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  SessionMetricsTracker,
  GAME_DISPLAY_NAMES,
  GAME_SPECIFIC_KEYS,
  NON_REACTION_TIME_GAMES,
  normalizeSessionRecord
} from '../src/engine/metrics';
import {
  calculateNextLevelV1,
  calculateNextLevelV2,
  evaluateAdaptiveProgression,
  getGameConfig,
  LEVEL_MIN,
  LEVEL_MAX
} from '../src/engine/adaptiveEngine';
import { generateSessionSummary } from '../src/engine/summary';
import { computeChildProgress } from '../src/engine/childProgress';
import { SessionService } from '../src/firebase/sessions';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { SessionSummaryModal } from '../src/components/SessionSummaryModal';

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

describe('Standardized Session Schema & Metric Calculations', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('produces standardized canonical fields and zero NaN/Infinity on empty zero-response sessions', () => {
    const tracker = new SessionMetricsTracker('focusTimer', 1);
    const summary = tracker.getSummary({
      gameSpecificMetrics: { completedIntervals: 1, checkIns: 0 }
    });

    expect(summary.sessionId).toMatch(/^sess_/);
    expect(summary.gameId).toBe('focusTimer');
    expect(summary.gameName).toBe('Focus Timer');
    expect(summary.difficultyLevel).toBe(1);
    expect(summary.correctResponses).toBe(0);
    expect(summary.incorrectResponses).toBe(0);
    expect(summary.accuracy).toBe(0);
    expect(summary.averageReactionTime).toBeNull();
    expect(Number.isFinite(summary.score)).toBe(true);
    expect(Number.isFinite(summary.duration)).toBe(true);
    expect(summary.duration).toBeGreaterThanOrEqual(1);
    expect(summary.completionStatus).toBe('completed');
    expect(summary.startedAt).toBeTruthy();
    expect(summary.completedAt).toBeTruthy();
    expect(summary.gameSpecificMetrics).toEqual({ completedIntervals: 1, checkIns: 0 });
  });

  it('ignores invalid reaction times (NaN, Infinity, negative) and computes mean of valid responses', () => {
    const tracker = new SessionMetricsTracker('quickTap', 2);
    tracker.recordHit(300);
    tracker.recordHit(NaN);
    tracker.recordHit(Infinity);
    tracker.recordHit(-50);
    tracker.recordHit(500);
    tracker.recordOmissionError();

    const summary = tracker.getSummary({
      gameSpecificMetrics: { targetsHit: 5, missedTargets: 1, streak: 5 }
    });

    expect(summary.correctResponses).toBe(5);
    expect(summary.incorrectResponses).toBe(1);
    expect(summary.accuracy).toBe(83.3);
    expect(summary.averageReactionTime).toBe(400);
  });

  it('excludes paused duration from active gameplay duration', () => {
    let fakeNow = 1000;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => fakeNow);

    const tracker = new SessionMetricsTracker('calmMaze', 1);
    fakeNow = 6000; // +5s active
    tracker.pause();
    fakeNow = 36000; // +30s paused (should be excluded)
    tracker.resume();
    fakeNow = 41000; // +5s active -> total active = 10s
    tracker.recordHit(900);

    const summary = tracker.getSummary({
      gameSpecificMetrics: { completedMaze: true, hintsUsed: 0, completionTime: 10 }
    });
    expect(summary.duration).toBe(10);
    expect(summary.durationSeconds).toBe(10);

    nowSpy.mockRestore();
  });

  it('preserves exact game-specific metrics per game without leaking irrelevant keys across games', async () => {
    const gamePayloads = {
      goNoGo: { commissionErrors: 1, omissionErrors: 2 },
      patternSequence: { sequenceLength: 4, recallAccuracy: 80 },
      memoryMatch: { pairsMatched: 3, movesCount: 5 },
      quickTap: { targetsHit: 8, missedTargets: 2, streak: 4 },
      focusTimer: { completedIntervals: 1, checkIns: 2 },
      trailTracker: { targetsFound: 6, missedTargets: 1 },
      ruleSwitch: { ruleSwitchErrors: 1, successfulSwitches: 3 },
      calmMaze: { completedMaze: true, hintsUsed: 1, completionTime: 24 }
    };

    for (const [gameId, specific] of Object.entries(gamePayloads)) {
      const tracker = new SessionMetricsTracker(gameId, 2);
      tracker.recordHit(420);
      const raw = tracker.getSummary({ gameSpecificMetrics: specific });
      const saved = await SessionService.saveSession('schema_user', raw);

      expect(saved.userId).toBe('schema_user');
      expect(saved.gameName).toBe(GAME_DISPLAY_NAMES[gameId]);
      expect(Object.keys(saved.gameSpecificMetrics).sort()).toEqual(
        [...GAME_SPECIFIC_KEYS[gameId]].sort()
      );
      expect(saved.gameSpecificMetrics).toEqual(specific);
    }
  });
});

describe('Adaptive Difficulty, Per-Game Isolation & Persistence Integrity', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('enforces V1 thresholds, boundaries, and V2 moving-average smoothing', () => {
    expect(calculateNextLevelV1(1, 50)).toBe(LEVEL_MIN);
    expect(calculateNextLevelV1(5, 98)).toBe(LEVEL_MAX);
    expect(calculateNextLevelV1(2, 60)).toBe(2);
    expect(calculateNextLevelV1(2, 89)).toBe(2);
    expect(calculateNextLevelV1(2, 90)).toBe(3);

    // Sanitizes NaN / insufficient history gracefully
    expect(calculateNextLevelV2(3, NaN, [])).toEqual({
      nextLevel: 3,
      smoothedAccuracy: 0,
      change: 'maintained'
    });
    expect(calculateNextLevelV2(1, 95, [])).toEqual({
      nextLevel: 2,
      smoothedAccuracy: 95,
      change: 'increased'
    });
  });

  it('isolates adaptive difficulty per game and ignores incomplete sessions', async () => {
    const uid = 'isolation_user';
    SessionService.setUserGameLevel(uid, 'quickTap', 2);
    SessionService.setUserGameLevel(uid, 'calmMaze', 4);

    // Save high-accuracy quickTap session
    const qt = new SessionMetricsTracker('quickTap', 2);
    qt.recordHit(320);
    const qtSummary = qt.getSummary({
      gameSpecificMetrics: { targetsHit: 1, missedTargets: 0, streak: 1 }
    });
    await SessionService.saveSession(uid, qtSummary);

    // Evaluate calmMaze with unrelated quickTap history mixed in
    const allHistory = await SessionService.getUserSessions(uid);
    const mazeLowSession = new SessionMetricsTracker('calmMaze', 4).getIncompleteSummary({
      completedMaze: false,
      hintsUsed: 2,
      completionTime: 10
    });

    const evalIncomplete = evaluateAdaptiveProgression(4, mazeLowSession, allHistory);
    expect(evalIncomplete.applied).toBe(false);
    expect(evalIncomplete.nextLevel).toBe(4);
    expect(SessionService.getUserGameLevel(uid, 'calmMaze')).toBe(4);
  });

  it('prevents duplicate session persistence and excludes incomplete sessions from storage & progress', async () => {
    const uid = 'integrity_user';
    const tracker = new SessionMetricsTracker('ruleSwitch', 2);
    tracker.recordHit(480);
    tracker.recordHit(510);
    const completed = tracker.getSummary({
      gameSpecificMetrics: { ruleSwitchErrors: 0, successfulSwitches: 2 }
    });

    // Save twice with identical sessionId
    const first = await SessionService.saveSession(uid, completed);
    const second = await SessionService.saveSession(uid, completed);
    expect(first.sessionId).toBe(second.sessionId);

    // Attempt to save incomplete session
    const incomplete = new SessionMetricsTracker('goNoGo', 1).getIncompleteSummary();
    const rejected = await SessionService.saveSession(uid, incomplete);
    expect(rejected).toBeNull();

    const persisted = await SessionService.getUserSessions(uid);
    expect(persisted).toHaveLength(1);
    expect(persisted[0].completionStatus).toBe('completed');

    const progress = computeChildProgress([...persisted, incomplete]);
    expect(progress.totalSessions).toBe(1);
    expect(progress.starsEarned).toBe(3);
  });
});

describe('Non-Clinical Session Summary & Modal Rendering', () => {
  it('includes score, responses, current/next levels, RT when applicable, and avoids clinical labels', () => {
    const session = normalizeSessionRecord(
      {
        gameId: 'goNoGo',
        level: 2,
        score: 650,
        correctResponses: 7,
        incorrectResponses: 3,
        accuracy: 70,
        averageReactionTime: 460,
        duration: 38,
        gameSpecificMetrics: { commissionErrors: 2, omissionErrors: 1 }
      },
      'child_summary'
    );

    const summary = generateSessionSummary(session, [], { nextLevel: 2, change: 'maintained' });
    expect(summary.score).toBe(650);
    expect(summary.correctResponses).toBe(7);
    expect(summary.incorrectResponses).toBe(3);
    expect(summary.currentLevel).toBe(2);
    expect(summary.nextRecommendedLevel).toBe(2);
    expect(summary.averageReactionTime).toBe(460);

    const textBlob = [summary.headline, ...summary.observations, summary.recommendedNextActivity]
      .join(' ')
      .toLowerCase();
    for (const forbidden of ['good', 'bad', 'smart', 'slow', 'inattentive']) {
      expect(textBlob).not.toMatch(new RegExp(`\\b${forbidden}\\b`, 'i'));
    }

    const html = renderToStaticMarkup(
      React.createElement(
        AccessibilityProvider,
        null,
        React.createElement(
          AudioProvider,
          null,
          React.createElement(SessionSummaryModal, {
            isOpen: true,
            summary,
            levelChange: 'maintained',
            onPlayAgain: () => {},
            onReturnHome: () => {}
          })
        )
      )
    );

    expect(html).toContain('650');
    expect(html).toContain('7 / 3');
    expect(html).toContain('460ms');
    expect(html).toContain('Level 2');
    expect(html).toContain('Next: Level 2');
  });

  it('never reports fabricated reaction times for Focus Timer across tracker, normalizer, summary, and modal', () => {
    const tracker = new SessionMetricsTracker('focusTimer', 1);
    tracker.recordHit(3048); // Even if passed, Focus Timer must not record RT
    tracker.recordHit();
    const rawSummary = tracker.getSummary({
      gameSpecificMetrics: { completedIntervals: 1, checkIns: 1 }
    });

    expect(rawSummary.averageReactionTime).toBeNull();
    expect(rawSummary.avgReactionTimeMs).toBe(0);
    expect(rawSummary.rtVariabilityMs).toBe(0);
    expect(rawSummary.accuracy).toBe(100);
    expect(rawSummary.score).toBe(250);
    expect(rawSummary.duration).toBeGreaterThanOrEqual(1);
    expect(rawSummary.gameSpecificMetrics).toEqual({ completedIntervals: 1, checkIns: 1 });

    // Even legacy Focus Timer records with non-null RT normalize to null
    const normalizedLegacy = normalizeSessionRecord(
      {
        gameId: 'focusTimer',
        level: 1,
        score: 250,
        correctResponses: 2,
        incorrectResponses: 0,
        accuracy: 100,
        averageReactionTime: 3048,
        avgReactionTimeMs: 3048,
        duration: 60,
        gameSpecificMetrics: { completedIntervals: 1, checkIns: 1 }
      },
      'focus_child'
    );
    expect(normalizedLegacy.averageReactionTime).toBeNull();
    expect(normalizedLegacy.avgReactionTimeMs).toBe(0);

    const summary = generateSessionSummary(normalizedLegacy, [], { nextLevel: 2, change: 'increased' });
    expect(summary.averageReactionTime).toBeNull();
    expect(summary.observations.join(' ').toLowerCase()).not.toContain('reaction time');
    expect(summary.observations.join(' ').toLowerCase()).not.toContain('response pace');
    expect(summary.observations.join(' ')).toContain('breathing interval');

    const modalHtml = renderToStaticMarkup(
      React.createElement(
        AccessibilityProvider,
        null,
        React.createElement(
          AudioProvider,
          null,
          React.createElement(SessionSummaryModal, {
            isOpen: true,
            summary,
            levelChange: 'increased',
            onPlayAgain: () => {},
            onReturnHome: () => {}
          })
        )
      )
    );
    expect(modalHtml).toContain('Not measured');
    expect(modalHtml).not.toContain('3048ms');
  });

  it('treats Calm Maze consistently as non-reaction-time across tracker, legacy normalization, summary, and modal', () => {
    expect(NON_REACTION_TIME_GAMES.has('focusTimer')).toBe(true);
    expect(NON_REACTION_TIME_GAMES.has('calmMaze')).toBe(true);

    const tracker = new SessionMetricsTracker('calmMaze', 2);
    tracker.recordHit(890);
    tracker.recordHit(1120);
    const rawSummary = tracker.getSummary({
      gameSpecificMetrics: { completedMaze: true, hintsUsed: 0, completionTime: 28 }
    });

    expect(rawSummary.averageReactionTime).toBeNull();
    expect(rawSummary.avgReactionTimeMs).toBe(0);
    expect(rawSummary.rtVariabilityMs).toBe(0);
    expect(rawSummary.score).toBe(250);
    expect(rawSummary.accuracy).toBe(100);
    expect(rawSummary.gameSpecificMetrics).toEqual({
      completedMaze: true,
      hintsUsed: 0,
      completionTime: 28
    });

    // Legacy Calm Maze record containing historical step RT normalizes cleanly without rewriting DB
    const legacyNormalized = normalizeSessionRecord(
      {
        sessionId: 'legacy_maze_1',
        gameId: 'calmMaze',
        level: 2,
        score: 250,
        correctResponses: 2,
        incorrectResponses: 0,
        accuracy: 100,
        averageReactionTime: 1420,
        avgReactionTimeMs: 1420,
        duration: 42,
        completionStatus: 'completed',
        gameSpecificMetrics: { completedMaze: true, hintsUsed: 0, completionTime: 42 }
      },
      'maze_child'
    );
    expect(legacyNormalized.averageReactionTime).toBeNull();
    expect(legacyNormalized.avgReactionTimeMs).toBe(0);

    // Even if a pre-normalized legacy summary object still has avgReactionTimeMs, modal never prints ms
    const summary = generateSessionSummary(legacyNormalized, [], { nextLevel: 3, change: 'increased' });
    expect(summary.averageReactionTime).toBeNull();
    expect(summary.observations.join(' ').toLowerCase()).not.toContain('reaction time');
    expect(summary.observations.join(' ').toLowerCase()).not.toContain('response pace');
    expect(summary.observations.join(' ')).toContain('Independent planning');

    const modalHtml = renderToStaticMarkup(
      React.createElement(
        AccessibilityProvider,
        null,
        React.createElement(
          AudioProvider,
          null,
          React.createElement(SessionSummaryModal, {
            isOpen: true,
            summary: { ...summary, averageReactionTime: 1420, avgReactionTimeMs: 1420 },
            levelChange: 'increased',
            onPlayAgain: () => {},
            onReturnHome: () => {}
          })
        )
      )
    );
    expect(modalHtml).toContain('Not measured');
    expect(modalHtml).not.toContain('1420ms');

    // Verify timed activities like Quick Tap remain completely unchanged
    const timedTracker = new SessionMetricsTracker('quickTap', 1);
    timedTracker.recordHit(340);
    timedTracker.recordHit(420);
    expect(timedTracker.getSummary().averageReactionTime).toBe(380);
  });
});
