/**
 * Central Reward, Star & Achievement Engine
 * Single source of truth for deterministic star rewards, duplicate filtering,
 * milestone tracking, and unlockable achievements derived strictly from completed sessions.
 */

export function toLocalDateKey(isoString) {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Filter to unique, valid, completed sessions in chronological order.
 * Prevents incomplete runs or duplicate sessionIds from inflating stars or achievements.
 */
export function getValidCompletedSessions(sessions = []) {
  if (!Array.isArray(sessions)) return [];
  const seenIds = new Set();
  const valid = [];

  const sorted = [...sessions].sort((a, b) => {
    const ta = new Date(a?.completedAt || a?.timestamp || 0).getTime();
    const tb = new Date(b?.completedAt || b?.timestamp || 0).getTime();
    return ta - tb;
  });

  for (const s of sorted) {
    if (!s || s.completionStatus === 'incomplete') continue;
    if (s.sessionId) {
      if (seenIds.has(s.sessionId)) continue;
      seenIds.add(s.sessionId);
    }
    valid.push(s);
  }

  return valid;
}

/**
 * Deterministic star calculation rule per completed session:
 * - Incomplete session: 0 stars
 * - Accuracy >= 90%: 3 stars
 * - Accuracy >= 75%: 2 stars
 * - Accuracy < 75%:  1 star (completion effort)
 */
export function calculateSessionStars(session) {
  if (!session || session.completionStatus === 'incomplete') return 0;
  const accuracy = Number.isFinite(Number(session.accuracy)) ? Number(session.accuracy) : 0;
  if (accuracy >= 90) return 3;
  if (accuracy >= 75) return 2;
  return 1;
}

export const REWARD_MILESTONES = [
  { id: 'star_sprout', title: 'Starlight Sprout', starsRequired: 5 },
  { id: 'calm_navigator', title: 'Calm Navigator', starsRequired: 15 },
  { id: 'focus_voyager', title: 'Focus Voyager', starsRequired: 30 },
  { id: 'luma_legend', title: 'Luma Legend', starsRequired: 50 }
];

export function computeStarMilestones(starsEarned = 0) {
  return REWARD_MILESTONES.map((m) => ({
    ...m,
    currentStars: starsEarned,
    reached: starsEarned >= m.starsRequired,
    remainingStars: Math.max(0, m.starsRequired - starsEarned),
    progressPct: Math.min(100, Math.round((starsEarned / m.starsRequired) * 100))
  }));
}

/**
 * Compute consecutive streak ending today/yesterday as well as best historical streak
 * and the exact session timestamp at which a target streak length was first achieved.
 */
export function analyzePracticeStreaks(completedSessions = [], referenceDate = new Date()) {
  const daySessionsMap = new Map();
  for (const s of completedSessions) {
    const key = toLocalDateKey(s.completedAt || s.timestamp);
    if (!key) continue;
    if (!daySessionsMap.has(key)) {
      daySessionsMap.set(key, s.completedAt || s.timestamp);
    }
  }

  const todayKey = toLocalDateKey(referenceDate.toISOString());
  const yesterdayDate = new Date(referenceDate);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterdayDate.toISOString());

  let currentStreakDays = 0;
  if (daySessionsMap.size > 0) {
    let cursor = null;
    if (daySessionsMap.has(todayKey)) {
      cursor = new Date(referenceDate);
    } else if (daySessionsMap.has(yesterdayKey)) {
      cursor = new Date(yesterdayDate);
    }

    while (cursor) {
      const key = toLocalDateKey(cursor.toISOString());
      if (key && daySessionsMap.has(key)) {
        currentStreakDays += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
  }

  // Chronological best streak & 3-day milestone unlock timestamp
  const sortedDayKeys = Array.from(daySessionsMap.keys()).sort();
  let bestStreakDays = 0;
  let running = 0;
  let prevDate = null;
  let threeDayUnlockAt = null;

  for (const key of sortedDayKeys) {
    const [y, m, d] = key.split('-').map(Number);
    const currDate = new Date(y, m - 1, d);
    if (prevDate) {
      const diffDays = Math.round((currDate - prevDate) / (1000 * 60 * 60 * 24));
      running = diffDays === 1 ? running + 1 : 1;
    } else {
      running = 1;
    }
    if (running > bestStreakDays) {
      bestStreakDays = running;
    }
    if (running >= 3 && !threeDayUnlockAt) {
      threeDayUnlockAt = daySessionsMap.get(key);
    }
    prevDate = currDate;
  }

  return {
    currentStreakDays,
    bestStreakDays,
    threeDayUnlockAt
  };
}

/**
 * Evaluate all achievements strictly from chronological completed session history.
 */
export function evaluateAchievements(sessions = [], referenceDate = new Date()) {
  const completed = getValidCompletedSessions(sessions);
  const totalSessions = completed.length;

  const uniqueGameTimestamps = new Map();
  const patternSessions = [];
  const memorySessions = [];

  for (const s of completed) {
    const ts = s.completedAt || s.timestamp || null;
    if (s.gameId && !uniqueGameTimestamps.has(s.gameId)) {
      uniqueGameTimestamps.set(s.gameId, ts);
    }
    if (s.gameId === 'patternSequence') {
      patternSessions.push(ts);
    }
    if (s.gameId === 'memoryMatch') {
      memorySessions.push(ts);
    }
  }

  const uniqueGamesCount = uniqueGameTimestamps.size;
  const uniqueTimestampsOrdered = Array.from(uniqueGameTimestamps.values());
  const streakInfo = analyzePracticeStreaks(completed, referenceDate);

  const nthTimestamp = (list, n) => (list.length >= n ? list[n - 1] || null : null);
  const nthSessionTimestamp = (n) =>
    completed.length >= n ? completed[n - 1].completedAt || completed[n - 1].timestamp || null : null;

  return [
    {
      id: 'first_adventure',
      title: 'First Adventure',
      description: 'Complete your very first Luma activity.',
      unlockCondition: 'Complete 1 activity',
      current: Math.min(1, totalSessions),
      target: 1,
      unit: 'session',
      unlocked: totalSessions >= 1,
      unlockedAt: nthSessionTimestamp(1)
    },
    {
      id: 'practice_explorer',
      title: 'Practice Explorer',
      description: 'Build steady momentum across 5 completed sessions.',
      unlockCondition: 'Complete 5 activities',
      current: Math.min(5, totalSessions),
      target: 5,
      unit: 'sessions',
      unlocked: totalSessions >= 5,
      unlockedAt: nthSessionTimestamp(5)
    },
    {
      id: 'trail_explorer',
      title: 'Curious Learner',
      description: 'Explore at least 3 different activities in the studio.',
      unlockCondition: 'Try 3 different games',
      current: Math.min(3, uniqueGamesCount),
      target: 3,
      unit: 'games',
      unlocked: uniqueGamesCount >= 3,
      unlockedAt: nthTimestamp(uniqueTimestampsOrdered, 3)
    },
    {
      id: 'pattern_finder',
      title: 'Pattern Finder',
      description: 'Complete 2 Pattern Sequence memory chime rounds.',
      unlockCondition: 'Complete 2 Pattern Sequence sessions',
      current: Math.min(2, patternSessions.length),
      target: 2,
      unit: 'sessions',
      unlocked: patternSessions.length >= 2,
      unlockedAt: nthTimestamp(patternSessions, 2)
    },
    {
      id: 'memory_collector',
      title: 'Memory Collector',
      description: 'Complete 2 Memory Match card pairing sessions.',
      unlockCondition: 'Complete 2 Memory Match sessions',
      current: Math.min(2, memorySessions.length),
      target: 2,
      unit: 'sessions',
      unlocked: memorySessions.length >= 2,
      unlockedAt: nthTimestamp(memorySessions, 2)
    },
    {
      id: 'steady_rhythm',
      title: 'Steady Explorer',
      description: 'Practice on 3 consecutive days to grow a steady rhythm.',
      unlockCondition: 'Maintain a 3-day practice streak',
      current: Math.min(3, Math.max(streakInfo.currentStreakDays, streakInfo.bestStreakDays)),
      target: 3,
      unit: 'days',
      unlocked: streakInfo.bestStreakDays >= 3,
      unlockedAt: streakInfo.threeDayUnlockAt
    },
    {
      id: 'activity_champion',
      title: 'Activity Champion',
      description: 'Reach 25 completed Luma practice sessions.',
      unlockCondition: 'Complete 25 activities',
      current: Math.min(25, totalSessions),
      target: 25,
      unit: 'sessions',
      unlocked: totalSessions >= 25,
      unlockedAt: nthSessionTimestamp(25)
    },
    {
      id: 'studio_master',
      title: 'Full Studio Explorer',
      description: 'Play all 8 Luma activities at least once.',
      unlockCondition: 'Complete all 8 games',
      current: Math.min(8, uniqueGamesCount),
      target: 8,
      unit: 'games',
      unlocked: uniqueGamesCount >= 8,
      unlockedAt: nthTimestamp(uniqueTimestampsOrdered, 8)
    }
  ];
}

export function getRewardEncouragement({ starsEarned = 0, unlockedCount = 0, totalAchievements = 8 }) {
  if (starsEarned === 0) {
    return 'Complete your first calm activity to earn stars and unlock your first badge!';
  }
  if (unlockedCount === totalAchievements) {
    return 'Incredible journey—you unlocked every studio achievement at your own pace!';
  }
  if (starsEarned >= 15) {
    return `You have collected ${starsEarned} stars and unlocked ${unlockedCount} badge${unlockedCount === 1 ? '' : 's'}. Keep enjoying your steady rhythm!`;
  }
  return `Nice momentum with ${starsEarned} star${starsEarned === 1 ? '' : 's'}! Every completed session adds stars toward your next milestone.`;
}

export function computeRewardsSummary(sessions = [], referenceDate = new Date()) {
  const completed = getValidCompletedSessions(sessions);
  const starsEarned = completed.reduce((sum, s) => sum + calculateSessionStars(s), 0);
  const achievements = evaluateAchievements(completed, referenceDate);
  const unlockedAchievements = achievements.filter((a) => a.unlocked);
  const lockedAchievements = achievements.filter((a) => !a.unlocked);
  const milestones = computeStarMilestones(starsEarned);

  return {
    starsEarned,
    completedCount: completed.length,
    achievements,
    unlockedAchievements,
    lockedAchievements,
    unlockedCount: unlockedAchievements.length,
    milestones,
    encouragementMessage: getRewardEncouragement({
      starsEarned,
      unlockedCount: unlockedAchievements.length,
      totalAchievements: achievements.length
    })
  };
}
