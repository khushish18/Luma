/**
 * Child Progress & Weekly / Per-Game Aggregation Helper
 * Derives today's progress, stars earned, practice streak, weekly activity,
 * per-game statistics, and achievement badges strictly from valid completed sessions.
 */

import {
  calculateSessionStars,
  computeRewardsSummary,
  getValidCompletedSessions,
  analyzePracticeStreaks,
  toLocalDateKey
} from './rewards';

export { calculateSessionStars };

export const DAILY_GOAL_TARGET = 3;

export function computeWeeklyActivity(sessions = [], referenceDate = new Date()) {
  const completed = getValidCompletedSessions(sessions);
  const buckets = [];
  const bucketMap = new Map();

  for (let i = 6; i >= 0; i--) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() - i);
    const dateKey = toLocalDateKey(d.toISOString());
    const dayLabel = d.toLocaleDateString([], { weekday: 'short' });
    const entry = {
      dateKey,
      dayLabel,
      sessionsCount: 0,
      durationSeconds: 0,
      durationMinutes: 0
    };
    buckets.push(entry);
    if (dateKey) {
      bucketMap.set(dateKey, entry);
    }
  }

  for (const s of completed) {
    const key = toLocalDateKey(s.completedAt || s.timestamp);
    const target = key ? bucketMap.get(key) : null;
    if (target) {
      target.sessionsCount += 1;
      const dur = s.duration ?? s.durationSeconds;
      const secs = Number.isFinite(Number(dur)) ? Math.max(0, Number(dur)) : 60;
      target.durationSeconds += secs;
    }
  }

  for (const entry of buckets) {
    entry.durationMinutes =
      entry.durationSeconds > 0 ? Math.max(1, Math.round(entry.durationSeconds / 60)) : 0;
  }

  return buckets;
}

export function computeGameProgressList(sessions = [], gameCatalog = [], getLevelFn = () => 1) {
  const completed = getValidCompletedSessions(sessions);

  return gameCatalog.map((game) => {
    const gameSessions = completed.filter((s) => s.gameId === game.id);
    const completedSessions = gameSessions.length;
    const currentLevel = getLevelFn ? getLevelFn(game.id) || 1 : 1;

    const bestScore =
      completedSessions > 0
        ? Math.max(...gameSessions.map((s) => (Number.isFinite(Number(s.score)) ? Number(s.score) : 0)))
        : null;

    const latestSession = completedSessions > 0 ? gameSessions[completedSessions - 1] : null;
    const latestAccuracy =
      latestSession && Number.isFinite(Number(latestSession.accuracy))
        ? Number(latestSession.accuracy)
        : null;

    const averageAccuracy =
      completedSessions > 0
        ? Math.round(
            gameSessions.reduce(
              (sum, s) => sum + (Number.isFinite(Number(s.accuracy)) ? Number(s.accuracy) : 0),
              0
            ) / completedSessions
          )
        : null;

    const history = gameSessions.slice(-5).map((s) => ({
      sessionId: s.sessionId,
      accuracy: Number.isFinite(Number(s.accuracy)) ? Number(s.accuracy) : 0,
      score: Number.isFinite(Number(s.score)) ? Number(s.score) : 0,
      level: s.difficultyLevel ?? s.level ?? 1,
      stars: calculateSessionStars(s),
      completedAt: s.completedAt || s.timestamp
    }));

    return {
      ...game,
      completedSessions,
      count: completedSessions,
      currentLevel,
      level: currentLevel,
      bestScore,
      latestAccuracy,
      avgAcc: averageAccuracy,
      averageAccuracy,
      history
    };
  });
}

export function computeChildProgress(sessions = [], referenceDate = new Date()) {
  const completedSessions = getValidCompletedSessions(sessions);
  const todayKey = toLocalDateKey(referenceDate.toISOString());

  let todayGamesCompleted = 0;
  let totalDurationSeconds = 0;
  let accuracySum = 0;
  const uniqueGamesPlayed = new Set();

  completedSessions.forEach((s) => {
    const key = toLocalDateKey(s.completedAt || s.timestamp);
    if (key && key === todayKey) {
      todayGamesCompleted += 1;
    }
    if (s.gameId) uniqueGamesPlayed.add(s.gameId);
    const dur = s.duration ?? s.durationSeconds;
    totalDurationSeconds += Number.isFinite(Number(dur)) ? Math.max(0, Number(dur)) : 60;
    accuracySum += Number.isFinite(Number(s.accuracy)) ? Number(s.accuracy) : 0;
  });

  const streakInfo = analyzePracticeStreaks(completedSessions, referenceDate);
  const rewards = computeRewardsSummary(completedSessions, referenceDate);
  const weeklyActivity = computeWeeklyActivity(completedSessions, referenceDate);

  const totalSessions = completedSessions.length;
  const totalCalmMinutes = Math.round(totalDurationSeconds / 60);
  const averageAccuracy = totalSessions > 0 ? Math.round(accuracySum / totalSessions) : 0;

  return {
    todayGamesCompleted,
    dailyGoalTarget: DAILY_GOAL_TARGET,
    starsEarned: rewards.starsEarned,
    currentStreakDays: streakInfo.currentStreakDays,
    bestStreakDays: streakInfo.bestStreakDays,
    totalSessions,
    totalDurationSeconds,
    totalCalmMinutes,
    averageAccuracy,
    uniqueGamesCount: uniqueGamesPlayed.size,
    playedGameIds: Array.from(uniqueGamesPlayed),
    badges: rewards.achievements,
    rewards,
    weeklyActivity,
    recentSessions: [...completedSessions]
      .sort(
        (a, b) =>
          new Date(b.completedAt || b.timestamp) - new Date(a.completedAt || a.timestamp)
      )
      .slice(0, 8)
  };
}
