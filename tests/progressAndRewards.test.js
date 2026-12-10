import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  calculateSessionStars,
  computeRewardsSummary,
  evaluateAchievements
} from '../src/engine/rewards';
import {
  computeChildProgress,
  computeWeeklyActivity,
  computeGameProgressList
} from '../src/engine/childProgress';
import { GAME_CATALOG } from '../src/games/GamesLibrary';
import { SessionService } from '../src/firebase/sessions';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { AuthProvider } from '../src/context/AuthContext';
import { ChildProgressPage } from '../src/dashboard/ChildProgressPage';
import { ChildRewardsPage } from '../src/dashboard/ChildRewardsPage';
import { ChildView } from '../src/dashboard/ChildView';
import { GameSelector } from '../src/games/GameSelector';
import { DailyProgressStrip } from '../src/components/home/DailyProgressStrip';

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

function collectElements(node, predicate, acc = []) {
  if (!node || typeof node !== 'object') return acc;
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, predicate, acc);
    return acc;
  }
  if (React.isValidElement(node)) {
    if (predicate(node)) acc.push(node);
    if (node.props && node.props.children) {
      collectElements(node.props.children, predicate, acc);
    }
  }
  return acc;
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

describe('Central Star & Reward Calculations', () => {
  it('awards deterministic stars strictly for valid completed sessions', () => {
    expect(calculateSessionStars(null)).toBe(0);
    expect(calculateSessionStars({ accuracy: 95, completionStatus: 'incomplete' })).toBe(0);
    expect(calculateSessionStars({ accuracy: 90 })).toBe(3);
    expect(calculateSessionStars({ accuracy: 75 })).toBe(2);
    expect(calculateSessionStars({ accuracy: 45 })).toBe(1);
  });

  it('prevents duplicate stars and duplicate achievement counts for identical sessionIds', () => {
    const duplicateSessions = [
      {
        sessionId: 'dup_1',
        gameId: 'quickTap',
        accuracy: 95,
        duration: 45,
        completedAt: '2026-12-05T10:00:00.000Z'
      },
      {
        sessionId: 'dup_1',
        gameId: 'quickTap',
        accuracy: 95,
        duration: 45,
        completedAt: '2026-12-05T10:00:00.000Z'
      },
      {
        sessionId: 'inc_1',
        gameId: 'calmMaze',
        accuracy: 100,
        completionStatus: 'incomplete',
        completedAt: '2026-12-05T10:05:00.000Z'
      }
    ];

    const summary = computeRewardsSummary(duplicateSessions);
    expect(summary.starsEarned).toBe(3);
    expect(summary.completedCount).toBe(1);
    expect(summary.unlockedCount).toBe(1);
    expect(summary.unlockedAchievements[0].id).toBe('first_adventure');
  });
});

describe('Achievement Unlock Conditions, Progress & Timestamps', () => {
  it('evaluates First Adventure, Curious Learner, Pattern Finder, Memory Collector, Steady Explorer, and Practice Explorer accurately', () => {
    const ref = new Date('2026-12-05T12:00:00.000Z');
    const sessions = [
      {
        sessionId: 's1',
        gameId: 'patternSequence',
        accuracy: 92,
        score: 300,
        duration: 60,
        completedAt: '2026-12-03T10:00:00.000Z'
      },
      {
        sessionId: 's2',
        gameId: 'patternSequence',
        accuracy: 80,
        score: 260,
        duration: 60,
        completedAt: '2026-12-04T10:00:00.000Z'
      },
      {
        sessionId: 's3',
        gameId: 'memoryMatch',
        accuracy: 90,
        score: 400,
        duration: 90,
        completedAt: '2026-12-05T09:00:00.000Z'
      },
      {
        sessionId: 's4',
        gameId: 'memoryMatch',
        accuracy: 88,
        score: 380,
        duration: 90,
        completedAt: '2026-12-05T10:00:00.000Z'
      },
      {
        sessionId: 's5',
        gameId: 'quickTap',
        accuracy: 94,
        score: 950,
        duration: 45,
        completedAt: '2026-12-05T11:00:00.000Z'
      }
    ];

    const achievements = evaluateAchievements(sessions, ref);
    const byId = Object.fromEntries(achievements.map((a) => [a.id, a]));

    expect(byId.first_adventure.unlocked).toBe(true);
    expect(byId.first_adventure.unlockedAt).toBe('2026-12-03T10:00:00.000Z');

    expect(byId.practice_explorer.unlocked).toBe(true);
    expect(byId.practice_explorer.unlockedAt).toBe('2026-12-05T11:00:00.000Z');

    expect(byId.trail_explorer.unlocked).toBe(true);
    expect(byId.trail_explorer.unlockedAt).toBe('2026-12-05T11:00:00.000Z');

    expect(byId.pattern_finder.unlocked).toBe(true);
    expect(byId.pattern_finder.unlockedAt).toBe('2026-12-04T10:00:00.000Z');

    expect(byId.memory_collector.unlocked).toBe(true);
    expect(byId.memory_collector.unlockedAt).toBe('2026-12-05T10:00:00.000Z');

    expect(byId.steady_rhythm.unlocked).toBe(true);
    expect(byId.steady_rhythm.unlockedAt).toBe('2026-12-05T09:00:00.000Z');

    // Still locked achievements retain honest progress and null timestamp
    expect(byId.activity_champion.unlocked).toBe(false);
    expect(byId.activity_champion.current).toBe(5);
    expect(byId.activity_champion.target).toBe(25);
    expect(byId.activity_champion.unlockedAt).toBeNull();

    expect(byId.studio_master.unlocked).toBe(false);
    expect(byId.studio_master.current).toBe(3);
  });
});

describe('Weekly Aggregation, Game-Wise Progress, Persistence & User Isolation', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('aggregates 7-day sessions count and duration per day accurately', () => {
    const ref = new Date('2026-12-05T15:00:00.000Z');
    const sessions = [
      {
        sessionId: 'w1',
        gameId: 'quickTap',
        accuracy: 90,
        duration: 120,
        completedAt: '2026-12-05T10:00:00.000Z'
      },
      {
        sessionId: 'w2',
        gameId: 'goNoGo',
        accuracy: 85,
        duration: 60,
        completedAt: '2026-12-05T11:00:00.000Z'
      },
      {
        sessionId: 'w3',
        gameId: 'calmMaze',
        accuracy: 100,
        duration: 180,
        completedAt: '2026-12-04T11:00:00.000Z'
      }
    ];

    const weekly = computeWeeklyActivity(sessions, ref);
    expect(weekly).toHaveLength(7);

    const todayBucket = weekly[6];
    expect(todayBucket.sessionsCount).toBe(2);
    expect(todayBucket.durationMinutes).toBe(3);

    const yesterdayBucket = weekly[5];
    expect(yesterdayBucket.sessionsCount).toBe(1);
    expect(yesterdayBucket.durationMinutes).toBe(3);

    const emptyWeekly = computeWeeklyActivity([], ref);
    expect(emptyWeekly.every((d) => d.sessionsCount === 0 && d.durationMinutes === 0)).toBe(true);
  });

  it('computes isolated per-game progress across all 8 games without cross-game mixing', () => {
    const sessions = [
      {
        sessionId: 'g1',
        gameId: 'quickTap',
        score: 700,
        accuracy: 80,
        level: 1,
        completedAt: '2026-12-04T10:00:00.000Z'
      },
      {
        sessionId: 'g2',
        gameId: 'quickTap',
        score: 950,
        accuracy: 92,
        level: 2,
        completedAt: '2026-12-05T10:00:00.000Z'
      }
    ];

    const list = computeGameProgressList(sessions, GAME_CATALOG, (id) =>
      id === 'quickTap' ? 2 : 1
    );
    expect(list).toHaveLength(8);

    const quickTap = list.find((g) => g.id === 'quickTap');
    expect(quickTap.completedSessions).toBe(2);
    expect(quickTap.currentLevel).toBe(2);
    expect(quickTap.bestScore).toBe(950);
    expect(quickTap.latestAccuracy).toBe(92);
    expect(quickTap.history).toHaveLength(2);

    const unplayed = list.find((g) => g.id === 'calmMaze');
    expect(unplayed.completedSessions).toBe(0);
    expect(unplayed.bestScore).toBeNull();
    expect(unplayed.latestAccuracy).toBeNull();
    expect(unplayed.history).toEqual([]);
  });

  it('persists child progress and rewards across refresh and isolates users', async () => {
    await SessionService.saveSession('child_alpha', {
      sessionId: 'alpha_1',
      gameId: 'quickTap',
      score: 900,
      accuracy: 95,
      duration: 60,
      level: 1
    });

    await SessionService.saveSession('child_beta', {
      sessionId: 'beta_1',
      gameId: 'memoryMatch',
      score: 400,
      accuracy: 70,
      duration: 60,
      level: 1
    });

    // Simulate reload by querying SessionService fresh from localStorage
    const alphaSessions = await SessionService.getUserSessions('child_alpha');
    const betaSessions = await SessionService.getUserSessions('child_beta');
    const freshSessions = await SessionService.getUserSessions('child_gamma');

    const alphaProgress = computeChildProgress(alphaSessions);
    const betaProgress = computeChildProgress(betaSessions);
    const freshProgress = computeChildProgress(freshSessions);

    expect(alphaProgress.starsEarned).toBe(3);
    expect(alphaProgress.totalSessions).toBe(1);
    expect(betaProgress.starsEarned).toBe(1);
    expect(freshProgress.starsEarned).toBe(0);
    expect(freshProgress.badges.every((b) => !b.unlocked)).toBe(true);
  });
});

describe('Progress & Rewards Page Rendering, Empty States & Navigation', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('renders ChildProgressPage & ChildRewardsPage cleanly in empty and populated states', () => {
    const emptyProgress = computeChildProgress([]);
    const emptyList = computeGameProgressList([], GAME_CATALOG, () => 1);

    const emptyProgressHtml = renderWithProviders(
      React.createElement(ChildProgressPage, {
        progress: emptyProgress,
        sessions: [],
        gameProgressList: emptyList,
        onNavigateSection: () => {},
        getGameTitle: (id) => id
      })
    );
    expect(emptyProgressHtml).toContain('Your Adventure Awaits!');
    expect(emptyProgressHtml).toContain('Game-Wise Progress (All 8 Activities)');
    expect(emptyProgressHtml).toContain('Calm Maze');

    const emptyRewardsHtml = renderWithProviders(
      React.createElement(ChildRewardsPage, {
        progress: emptyProgress,
        onNavigateSection: () => {}
      })
    );
    expect(emptyRewardsHtml).toContain('Unlocked Achievements (0)');
    expect(emptyRewardsHtml).toContain('Next Achievements to Unlock (8)');
    expect(emptyRewardsHtml).toContain('First Adventure');
  });

  it('wires navigation from Home DailyProgressStrip and ChildView sections to Progress and Rewards', () => {
    const onNavigateSection = vi.fn();
    const selectorTree = GameSelector({
      uid: 'nav_user',
      onSelectGame: () => {},
      getGameLevel: () => 1,
      progress: {
        todayGamesCompleted: 1,
        dailyGoalTarget: 3,
        starsEarned: 3,
        currentStreakDays: 1,
        playedGameIds: [],
        recentSessions: []
      },
      onNavigateSection,
      selectedCategory: 'all',
      onSelectCategory: () => {}
    });

    const stripEl = collectElements(selectorTree, (el) => el.type === DailyProgressStrip)[0];
    stripEl.props.onOpenProgress();
    stripEl.props.onOpenRewards();
    expect(onNavigateSection).toHaveBeenNthCalledWith(1, 'progress');
    expect(onNavigateSection).toHaveBeenNthCalledWith(2, 'rewards');

    const progressHtml = renderWithProviders(
      React.createElement(ChildView, {
        activeSection: 'progress',
        navNonce: 1,
        onChangeSection: () => {},
        onTodayStatsChange: () => {}
      })
    );
    expect(progressHtml).toContain('Your Progress');

    const rewardsHtml = renderWithProviders(
      React.createElement(ChildView, {
        activeSection: 'rewards',
        navNonce: 2,
        onChangeSection: () => {},
        onTodayStatsChange: () => {}
      })
    );
    expect(rewardsHtml).toContain('Stars &amp; Rewards');
  });
});
