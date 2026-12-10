/**
 * Rule-Based Caregiver Analytics & Insights Engine
 * Reuses standardized metrics, progress, and adaptive data helpers with strict per-user isolation
 * and zero synthetic data or clinical/diagnostic claims.
 */

import {
  getValidCompletedSessions,
  analyzePracticeStreaks,
  toLocalDateKey
} from './rewards';
import { computeWeeklyActivity, computeGameProgressList } from './childProgress';
import { GAME_DISPLAY_NAMES, NON_REACTION_TIME_GAMES } from './metrics';

export const CAREGIVER_GAMES_META = [
  {
    id: 'quickTap',
    label: 'Quick Tap',
    title: 'Quick Tap',
    category: 'Attention & Focus',
    hasMeaningfulReactionTime: true
  },
  {
    id: 'goNoGo',
    label: 'Go / No-Go',
    title: 'Go / No-Go',
    category: 'Self-Control',
    hasMeaningfulReactionTime: true
  },
  {
    id: 'patternSequence',
    label: 'Pattern Sequence',
    title: 'Pattern Sequence',
    category: 'Memory',
    hasMeaningfulReactionTime: true
  },
  {
    id: 'memoryMatch',
    label: 'Memory Match',
    title: 'Memory Match',
    category: 'Memory',
    hasMeaningfulReactionTime: true
  },
  {
    id: 'focusTimer',
    label: 'Focus Timer',
    title: 'Focus Timer',
    category: 'Planning & Calm',
    hasMeaningfulReactionTime: false
  },
  {
    id: 'trailTracker',
    label: 'Trail Tracker',
    title: 'Trail Tracker',
    category: 'Attention & Focus',
    hasMeaningfulReactionTime: true
  },
  {
    id: 'ruleSwitch',
    label: 'Rule Switch',
    title: 'Rule Switch',
    category: 'Self-Control',
    hasMeaningfulReactionTime: true
  },
  {
    id: 'calmMaze',
    label: 'Calm Maze',
    title: 'Calm Maze',
    category: 'Planning & Calm',
    hasMeaningfulReactionTime: false
  }
];

export const DATE_RANGE_OPTIONS = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' }
];

const TIMED_GAME_IDS = new Set(
  CAREGIVER_GAMES_META.filter(
    (g) => g.hasMeaningfulReactionTime && !NON_REACTION_TIME_GAMES.has(g.id)
  ).map((g) => g.id)
);

export function hasMeaningfulReactionTime(gameId) {
  return !NON_REACTION_TIME_GAMES.has(gameId) && TIMED_GAME_IDS.has(gameId);
}

export function filterSessionsByDateRange(
  sessions = [],
  dateRange = 'all',
  referenceDate = new Date()
) {
  const completed = getValidCompletedSessions(sessions);
  if (dateRange !== '7d' && dateRange !== '30d') {
    return completed;
  }

  const days = dateRange === '7d' ? 7 : 30;
  const endDay = new Date(referenceDate);
  endDay.setHours(23, 59, 59, 999);

  const startDay = new Date(referenceDate);
  startDay.setDate(startDay.getDate() - (days - 1));
  startDay.setHours(0, 0, 0, 0);

  return completed.filter((s) => {
    const dt = new Date(s.completedAt || s.timestamp);
    if (Number.isNaN(dt.getTime())) return false;
    return dt.getTime() >= startDay.getTime() && dt.getTime() <= endDay.getTime();
  });
}

export function computeCaregiverKpis(
  allSessions = [],
  filteredSessions = [],
  referenceDate = new Date()
) {
  const allCompleted = getValidCompletedSessions(allSessions);
  const completed = getValidCompletedSessions(filteredSessions);

  const totalSessions = completed.length;
  const totalActiveSeconds = completed.reduce((sum, s) => {
    const dur = s.duration ?? s.durationSeconds;
    return sum + (Number.isFinite(Number(dur)) ? Math.max(0, Number(dur)) : 0);
  }, 0);

  const totalActiveMinutes =
    totalActiveSeconds > 0 ? Math.max(1, Math.round(totalActiveSeconds / 60)) : 0;

  const averageAccuracy =
    totalSessions > 0
      ? Math.round(
          completed.reduce(
            (sum, s) => sum + (Number.isFinite(Number(s.accuracy)) ? Number(s.accuracy) : 0),
            0
          ) / totalSessions
        )
      : null;

  const timedSessions = completed.filter((s) => {
    if (!hasMeaningfulReactionTime(s.gameId)) return false;
    const rt = s.averageReactionTime ?? s.avgReactionTimeMs;
    return rt !== null && rt !== undefined && Number.isFinite(Number(rt)) && Number(rt) > 0;
  });

  const averageReactionTime =
    timedSessions.length > 0
      ? Math.round(
          timedSessions.reduce(
            (sum, s) => sum + Number(s.averageReactionTime ?? s.avgReactionTimeMs),
            0
          ) / timedSessions.length
        )
      : null;

  const streakInfo = analyzePracticeStreaks(allCompleted, referenceDate);
  const gamesExplored = new Set(completed.map((s) => s.gameId).filter(Boolean)).size;

  return {
    totalSessions,
    totalActiveSeconds,
    totalActiveMinutes,
    averageAccuracy,
    averageReactionTime,
    currentStreakDays: streakInfo.currentStreakDays,
    bestStreakDays: streakInfo.bestStreakDays,
    gamesExplored,
    totalAvailableGames: CAREGIVER_GAMES_META.length
  };
}

export function computeWeeklyComparison(sessions = [], referenceDate = new Date()) {
  const completed = getValidCompletedSessions(sessions);
  const currentWeekDaily = computeWeeklyActivity(completed, referenceDate);

  const currentWeekSessions = currentWeekDaily.reduce((sum, d) => sum + d.sessionsCount, 0);
  const currentWeekSeconds = currentWeekDaily.reduce((sum, d) => sum + d.durationSeconds, 0);
  const currentWeekMinutes =
    currentWeekSeconds > 0 ? Math.max(1, Math.round(currentWeekSeconds / 60)) : 0;
  const currentWeekDaysActive = currentWeekDaily.filter((d) => d.sessionsCount > 0).length;

  // Previous week: [today - 13 days .. today - 7 days]
  const prevEnd = new Date(referenceDate);
  prevEnd.setDate(prevEnd.getDate() - 7);
  prevEnd.setHours(23, 59, 59, 999);

  const prevStart = new Date(referenceDate);
  prevStart.setDate(prevStart.getDate() - 13);
  prevStart.setHours(0, 0, 0, 0);

  const prevSessionsList = completed.filter((s) => {
    const dt = new Date(s.completedAt || s.timestamp);
    if (Number.isNaN(dt.getTime())) return false;
    return dt.getTime() >= prevStart.getTime() && dt.getTime() <= prevEnd.getTime();
  });

  const previousWeekSessions = prevSessionsList.length;
  const previousWeekSeconds = prevSessionsList.reduce((sum, s) => {
    const dur = s.duration ?? s.durationSeconds;
    return sum + (Number.isFinite(Number(dur)) ? Math.max(0, Number(dur)) : 0);
  }, 0);
  const previousWeekMinutes =
    previousWeekSeconds > 0 ? Math.max(1, Math.round(previousWeekSeconds / 60)) : 0;

  const hasPreviousWeekData = previousWeekSessions > 0;
  const sessionDelta = hasPreviousWeekData ? currentWeekSessions - previousWeekSessions : null;
  const sessionDeltaPct = hasPreviousWeekData
    ? Math.round(((currentWeekSessions - previousWeekSessions) / previousWeekSessions) * 100)
    : null;
  const durationDeltaMinutes = hasPreviousWeekData
    ? currentWeekMinutes - previousWeekMinutes
    : null;

  return {
    currentWeekDaily,
    currentWeekSessions,
    currentWeekSeconds,
    currentWeekMinutes,
    currentWeekDaysActive,
    previousWeekSessions,
    previousWeekMinutes,
    hasPreviousWeekData,
    sessionDelta,
    sessionDeltaPct,
    durationDeltaMinutes
  };
}

function summarizeGameSpecificDomain(gameId, gameSessions = []) {
  if (gameSessions.length === 0) return 'No completed sessions yet';
  const latest = gameSessions[gameSessions.length - 1];
  const specific = {
    ...(latest || {}),
    ...(latest.gameSpecificMetrics || {})
  };

  switch (gameId) {
    case 'goNoGo': {
      const avgComm = Math.round(
        gameSessions.reduce((s, x) => s + (x.commissionErrors ?? 0), 0) / gameSessions.length
      );
      return `Avg hold-signal taps: ${avgComm}`;
    }
    case 'patternSequence':
      return specific.sequenceLength
        ? `Latest sequence: ${specific.sequenceLength} steps (${specific.recallAccuracy ?? latest.accuracy}% recall)`
        : `Latest recall: ${latest.accuracy ?? 0}%`;
    case 'memoryMatch':
      return specific.movesCount !== undefined
        ? `Latest run: ${specific.pairsMatched ?? '-'} pairs in ${specific.movesCount} moves`
        : `${gameSessions.length} completed matches`;
    case 'quickTap':
      return specific.streak !== undefined
        ? `Best streak (latest): ${specific.streak} hits`
        : `Targets hit (latest): ${latest.correctResponses ?? latest.correct ?? 0}`;
    case 'focusTimer': {
      const totalCheckIns = gameSessions.reduce(
        (sum, x) => sum + (x.gameSpecificMetrics?.checkIns ?? x.checkIns ?? 0),
        0
      );
      return `Total calm check-ins: ${totalCheckIns}`;
    }
    case 'trailTracker':
      return specific.targetsFound !== undefined
        ? `Latest targets found: ${specific.targetsFound}`
        : `${gameSessions.length} trails completed`;
    case 'ruleSwitch':
      return `Latest switch slips: ${specific.ruleSwitchErrors ?? latest.ruleSwitchErrors ?? 0}`;
    case 'calmMaze': {
      const totalHints = gameSessions.reduce(
        (sum, x) => sum + (x.gameSpecificMetrics?.hintsUsed ?? x.hintsUsed ?? 0),
        0
      );
      return `Total path hints used: ${totalHints}`;
    }
    default:
      return `${gameSessions.length} completed`;
  }
}

export function computeCaregiverGameAnalytics(sessions = [], getLevelFn = () => 1) {
  const completed = getValidCompletedSessions(sessions);
  const baseList = computeGameProgressList(completed, CAREGIVER_GAMES_META, getLevelFn);

  return baseList.map((game) => {
    const gameSessions = completed.filter((s) => s.gameId === game.id);
    const timed = game.hasMeaningfulReactionTime
      ? gameSessions.filter((s) => {
          const rt = s.averageReactionTime ?? s.avgReactionTimeMs;
          return rt !== null && rt !== undefined && Number.isFinite(Number(rt)) && Number(rt) > 0;
        })
      : [];

    const avgReactionTime =
      timed.length > 0
        ? Math.round(
            timed.reduce(
              (sum, s) => sum + Number(s.averageReactionTime ?? s.avgReactionTimeMs),
              0
            ) / timed.length
          )
        : null;

    const recordedLevels = gameSessions.map(
      (s) => s.difficultyLevel ?? s.level ?? 1
    );
    const previousLevels = recordedLevels.slice(0, -1);
    const firstLevel = recordedLevels.length > 0 ? recordedLevels[0] : game.currentLevel;

    let levelDirection = 'initial';
    let levelChangeSummary = `Starting at Level ${game.currentLevel}`;

    if (gameSessions.length > 0) {
      if (game.currentLevel > firstLevel) {
        levelDirection = 'increased';
        levelChangeSummary = `Moved from Level ${firstLevel} to Level ${game.currentLevel}`;
      } else if (game.currentLevel < firstLevel) {
        levelDirection = 'decreased';
        levelChangeSummary = `Stepped down from Level ${firstLevel} to Level ${game.currentLevel}`;
      } else {
        levelDirection = 'maintained';
        levelChangeSummary = `Stayed at Level ${game.currentLevel}`;
      }
    }

    return {
      ...game,
      avgReactionTime,
      recordedLevels,
      previousLevels,
      levelDirection,
      levelChangeSummary,
      domainSummary: summarizeGameSpecificDomain(game.id, gameSessions)
    };
  });
}

export function generateCaregiverInsights(allSessions = [], referenceDate = new Date()) {
  const completed = getValidCompletedSessions(allSessions);
  const insights = [];

  if (completed.length < 2) {
    insights.push(
      completed.length === 0
        ? 'There is not enough recent data to show a trend yet.'
        : '1 activity has been completed so far. Complete a couple more sessions to view practice trends.'
    );
    return insights;
  }

  const weekSessions = filterSessionsByDateRange(completed, '7d', referenceDate);
  const weeklyComp = computeWeeklyComparison(completed, referenceDate);

  // 1. Most practiced activity this week
  if (weekSessions.length > 0) {
    const counts = new Map();
    for (const s of weekSessions) {
      counts.set(s.gameId, (counts.get(s.gameId) || 0) + 1);
    }
    let topId = null;
    let topCount = 0;
    for (const [gId, count] of counts.entries()) {
      if (count > topCount) {
        topId = gId;
        topCount = count;
      }
    }
    if (topId) {
      const name = GAME_DISPLAY_NAMES[topId] || topId;
      insights.push(
        `${name} was practiced ${topCount} ${topCount === 1 ? 'time' : 'times'} in the last 7 days.`
      );
    }

    const uniqueThisWeek = counts.size;
    insights.push(
      `${uniqueThisWeek} different ${uniqueThisWeek === 1 ? 'activity was' : 'activities were'} explored this week.`
    );
  } else {
    insights.push('No sessions were recorded in the last 7 days.');
  }

  // 2. Latest vs prior accuracy on any game with >= 2 sessions
  const byGame = new Map();
  for (const s of completed) {
    if (!byGame.has(s.gameId)) byGame.set(s.gameId, []);
    byGame.get(s.gameId).push(s);
  }
  for (const [gId, list] of byGame.entries()) {
    if (list.length >= 2) {
      const latestAcc = list[list.length - 1].accuracy ?? 0;
      const prevAcc = list[list.length - 2].accuracy ?? 0;
      const name = GAME_DISPLAY_NAMES[gId] || gId;
      if (latestAcc > prevAcc) {
        insights.push(
          `${name} accuracy was higher in the latest completed session (${latestAcc}% vs ${prevAcc}%).`
        );
      } else if (latestAcc === prevAcc) {
        insights.push(`${name} accuracy held steady at ${latestAcc}% across the last two sessions.`);
      } else {
        insights.push(
          `${name} accuracy was ${latestAcc}% in the latest session compared with ${prevAcc}% previously.`
        );
      }
      break;
    }
  }

  // 3. Week-over-week duration context only when previous week exists
  if (weeklyComp.hasPreviousWeekData) {
    insights.push(
      `Active practice time this week was ${weeklyComp.currentWeekMinutes} min compared with ${weeklyComp.previousWeekMinutes} min in the prior 7-day period.`
    );
  }

  return insights;
}
