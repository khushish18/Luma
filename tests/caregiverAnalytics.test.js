import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  filterSessionsByDateRange,
  computeCaregiverKpis,
  computeWeeklyComparison,
  computeCaregiverGameAnalytics,
  generateCaregiverInsights,
  hasMeaningfulReactionTime
} from '../src/engine/caregiverAnalytics';
import { buildCaregiverReportData } from '../src/dashboard/WeeklyReportPdf';
import { SessionService } from '../src/firebase/sessions';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { AuthProvider } from '../src/context/AuthContext';
import { CaregiverView } from '../src/dashboard/CaregiverView';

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

function renderWithProviders(element) {
  return renderToStaticMarkup(
    React.createElement(
      AccessibilityProvider,
      null,
      React.createElement(AudioProvider, null, React.createElement(AuthProvider, null, element))
    )
  );
}

describe('Caregiver KPIs, Date Filters & Weekly Comparison', () => {
  const ref = new Date('2026-12-05T15:00:00.000Z');
  const sampleSessions = [
    {
      sessionId: 'c1',
      gameId: 'quickTap',
      score: 900,
      accuracy: 90,
      averageReactionTime: 400,
      duration: 60,
      level: 1,
      completedAt: '2026-12-05T10:00:00.000Z'
    },
    {
      sessionId: 'c2',
      gameId: 'focusTimer',
      score: 200,
      accuracy: 100,
      averageReactionTime: 500, // FocusTimer is untimed/pacing; should be excluded from timed RT mean
      duration: 120,
      level: 1,
      completedAt: '2026-12-04T10:00:00.000Z'
    },
    {
      sessionId: 'c3',
      gameId: 'patternSequence',
      score: 400,
      accuracy: 80,
      averageReactionTime: 600,
      duration: 60,
      level: 2,
      completedAt: '2026-11-20T10:00:00.000Z' // 15 days ago (in 30d, outside 7d)
    },
    {
      sessionId: 'c4',
      gameId: 'calmMaze',
      score: 100,
      accuracy: 100,
      duration: 90,
      level: 1,
      completedAt: '2026-10-10T10:00:00.000Z' // outside 30d
    }
  ];

  it('filters completed sessions by 7d, 30d, and all-time ranges accurately', () => {
    expect(filterSessionsByDateRange(sampleSessions, '7d', ref)).toHaveLength(2);
    expect(filterSessionsByDateRange(sampleSessions, '30d', ref)).toHaveLength(3);
    expect(filterSessionsByDateRange(sampleSessions, 'all', ref)).toHaveLength(4);
  });

  it('computes caregiver KPIs using only meaningful timed RTs and valid sessions', () => {
    const filtered7d = filterSessionsByDateRange(sampleSessions, '7d', ref);
    const kpis = computeCaregiverKpis(sampleSessions, filtered7d, ref);

    expect(kpis.totalSessions).toBe(2);
    expect(kpis.totalActiveMinutes).toBe(3); // 60 + 120 = 180s
    expect(kpis.averageAccuracy).toBe(95); // (90 + 100) / 2
    expect(kpis.averageReactionTime).toBe(400); // FocusTimer excluded
    expect(kpis.currentStreakDays).toBe(2);
    expect(kpis.gamesExplored).toBe(2);
  });

  it('computes weekly activity comparison without misleading % when prior week has zero data', () => {
    const compNoPrior = computeWeeklyComparison(sampleSessions.slice(0, 2), ref);
    expect(compNoPrior.currentWeekSessions).toBe(2);
    expect(compNoPrior.previousWeekSessions).toBe(0);
    expect(compNoPrior.hasPreviousWeekData).toBe(false);
    expect(compNoPrior.sessionDeltaPct).toBeNull();

    const withPrior = [
      ...sampleSessions.slice(0, 2),
      {
        sessionId: 'prev1',
        gameId: 'goNoGo',
        accuracy: 80,
        duration: 60,
        completedAt: '2026-11-27T10:00:00.000Z'
      }
    ];
    const compWithPrior = computeWeeklyComparison(withPrior, ref);
    expect(compWithPrior.hasPreviousWeekData).toBe(true);
    expect(compWithPrior.previousWeekSessions).toBe(1);
    expect(compWithPrior.sessionDelta).toBe(1);
    expect(compWithPrior.sessionDeltaPct).toBe(100);
  });
});

describe('Per-Game Analytics, Adaptive History & Non-Diagnostic Insights', () => {
  it('excludes reaction time from Focus Timer and Calm Maze while summarizing all 8 games', () => {
    expect(hasMeaningfulReactionTime('focusTimer')).toBe(false);
    expect(hasMeaningfulReactionTime('calmMaze')).toBe(false);
    expect(hasMeaningfulReactionTime('quickTap')).toBe(true);

    const sessions = [
      {
        sessionId: 'a1',
        gameId: 'patternSequence',
        score: 300,
        accuracy: 75,
        averageReactionTime: 520,
        difficultyLevel: 1,
        completedAt: '2026-12-03T10:00:00.000Z'
      },
      {
        sessionId: 'a2',
        gameId: 'patternSequence',
        score: 420,
        accuracy: 95,
        averageReactionTime: 460,
        difficultyLevel: 2,
        completedAt: '2026-12-05T10:00:00.000Z'
      },
      {
        sessionId: 'a3',
        gameId: 'focusTimer',
        score: 200,
        accuracy: 100,
        averageReactionTime: 900,
        difficultyLevel: 1,
        completedAt: '2026-12-05T11:00:00.000Z',
        gameSpecificMetrics: { completedIntervals: 1, checkIns: 1 }
      }
    ];

    const analytics = computeCaregiverGameAnalytics(sessions, (id) =>
      id === 'patternSequence' ? 2 : 1
    );
    expect(analytics).toHaveLength(8);

    const pattern = analytics.find((g) => g.id === 'patternSequence');
    expect(pattern.completedSessions).toBe(2);
    expect(pattern.bestScore).toBe(420);
    expect(pattern.latestAccuracy).toBe(95);
    expect(pattern.averageAccuracy).toBe(85);
    expect(pattern.avgReactionTime).toBe(490);
    expect(pattern.previousLevels).toEqual([1]);
    expect(pattern.levelDirection).toBe('increased');

    const focus = analytics.find((g) => g.id === 'focusTimer');
    expect(focus.avgReactionTime).toBeNull();
  });

  it('generates transparent rule-based insights without clinical or diagnostic claims', () => {
    const ref = new Date('2026-12-05T15:00:00.000Z');
    const emptyInsights = generateCaregiverInsights([], ref);
    expect(emptyInsights[0]).toContain('not enough recent data');

    const sessions = [
      {
        sessionId: 'i1',
        gameId: 'quickTap',
        accuracy: 80,
        duration: 60,
        completedAt: '2026-12-04T10:00:00.000Z'
      },
      {
        sessionId: 'i2',
        gameId: 'quickTap',
        accuracy: 92,
        duration: 60,
        completedAt: '2026-12-05T10:00:00.000Z'
      },
      {
        sessionId: 'i3',
        gameId: 'memoryMatch',
        accuracy: 88,
        duration: 90,
        completedAt: '2026-12-05T11:00:00.000Z'
      }
    ];

    const insights = generateCaregiverInsights(sessions, ref);
    const joined = insights.join(' ');
    expect(joined).toContain('Quick Tap was practiced 2 times');
    expect(joined).toContain('2 different activities were explored this week');
    expect(joined).toContain('Quick Tap accuracy was higher in the latest completed session');
    expect(joined.toLowerCase()).not.toMatch(/\b(adhd|disorder|diagnos|clinical|smart|slow|bad)\b/);
  });
});

describe('PDF Report Generation, CaregiverView Rendering & User Isolation', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('builds safe PDF report data for both empty and populated sessions', () => {
    const ref = new Date('2026-12-05T15:00:00.000Z');
    const emptyReport = buildCaregiverReportData({ displayName: 'Maya' }, [], {
      dateRange: '7d',
      referenceDate: ref
    });
    expect(emptyReport.childName).toBe('Maya');
    expect(emptyReport.reportingPeriod).toContain('Last 7 Days');
    expect(emptyReport.kpis.totalSessions).toBe(0);
    expect(emptyReport.kpis.averageAccuracy).toBeNull();
    expect(emptyReport.recentSessions).toEqual([]);

    const populated = buildCaregiverReportData(
      { displayName: 'Maya' },
      [
        {
          sessionId: 'r1',
          gameId: 'calmMaze',
          score: 250,
          accuracy: 100,
          averageReactionTime: 1850,
          avgReactionTimeMs: 1850,
          duration: 45,
          level: 2,
          completedAt: '2026-12-05T11:00:00.000Z'
        }
      ],
      { dateRange: '7d', referenceDate: ref }
    );
    expect(populated.kpis.totalSessions).toBe(1);
    expect(populated.kpis.averageReactionTime).toBeNull();
    expect(populated.gameAnalytics.find((g) => g.id === 'calmMaze').avgReactionTime).toBeNull();
    expect(populated.recentSessions).toHaveLength(1);
  });

  it('renders CaregiverView heading and enforces strict per-user isolation in SessionService', async () => {
    await SessionService.saveSession('child_one', {
      sessionId: 'u1_1',
      gameId: 'quickTap',
      score: 900,
      accuracy: 95,
      duration: 60
    });
    await SessionService.saveSession('child_two', {
      sessionId: 'u2_1',
      gameId: 'goNoGo',
      score: 450,
      accuracy: 70,
      duration: 60
    });

    const oneData = await SessionService.getUserSessions('child_one');
    const twoData = await SessionService.getUserSessions('child_two');
    expect(oneData).toHaveLength(1);
    expect(oneData[0].gameId).toBe('quickTap');
    expect(twoData).toHaveLength(1);
    expect(twoData[0].gameId).toBe('goNoGo');

    const html = renderWithProviders(
      React.createElement(CaregiverView, { onSwitchToChild: () => {} })
    );
    expect(html).toContain('Caregiver Overview');
    expect(html).toContain('A clear picture of practice, progress and activity.');
  });
});
