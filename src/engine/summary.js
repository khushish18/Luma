/**
 * Rule-Based Session Summary Generator
 * Produces structured, encouraging, and actionable caregiver/child feedback without external AI calls.
 */

import { calculateSessionStars } from './rewards';
import { NON_REACTION_TIME_GAMES } from './metrics';

export const GAME_TITLES_WITH_SKILL = {
  quickTap: 'Quick Tap (Visual Attention)',
  goNoGo: 'Go / No-Go (Impulse Control)',
  patternSequence: 'Pattern Sequence (Working Memory)',
  memoryMatch: 'Memory Match (Visuospatial Focus)',
  focusTimer: 'Focus Timer (Sustained Focus)',
  trailTracker: 'Trail Tracker (Visual Search)',
  ruleSwitch: 'Rule Switch (Cognitive Flexibility)',
  calmMaze: 'Calm Maze (Path Planning)'
};

export function generateSessionSummary(session = {}, _priorSessions = [], adaptiveResult = null) {
  const gameId = session.gameId;
  const currentLevel = session.difficultyLevel ?? session.level ?? 1;
  const nextRecommendedLevel =
    adaptiveResult?.nextLevel ?? session.nextRecommendedLevel ?? currentLevel;
  const accuracy = Number.isFinite(Number(session.accuracy)) ? Number(session.accuracy) : 0;
  const score = Number.isFinite(Number(session.score)) ? Number(session.score) : 0;
  const correctResponses = session.correctResponses ?? session.correct ?? 0;
  const incorrectResponses = session.incorrectResponses ?? session.incorrect ?? 0;
  const rawRt = session.averageReactionTime ?? session.avgReactionTimeMs ?? null;
  const averageReactionTime =
    !NON_REACTION_TIME_GAMES.has(gameId) &&
    rawRt !== null &&
    Number.isFinite(Number(rawRt)) &&
    Number(rawRt) > 0
      ? Math.round(Number(rawRt))
      : null;
  const avgReactionTimeMs = averageReactionTime ?? 0;
  const duration = session.duration ?? session.durationSeconds ?? 0;

  const specific = {
    ...(session || {}),
    ...(session.gameSpecificMetrics || {})
  };
  const commissionErrors = specific.commissionErrors ?? session.commissionErrors ?? 0;
  const omissionErrors = specific.omissionErrors ?? session.omissionErrors ?? 0;
  const ruleSwitchErrors = specific.ruleSwitchErrors ?? session.ruleSwitchErrors ?? 0;
  const hintsUsed = specific.hintsUsed ?? session.hintsUsed ?? 0;
  const bestStreak = specific.streak ?? session.bestStreak ?? 0;

  const gameTitle = GAME_TITLES_WITH_SKILL[gameId] || session.gameName || 'Cognitive Mini-Game';
  const gameName = session.gameName || gameTitle.split(' (')[0];

  // 1. Encouraging, non-clinical Headline
  let headline = 'Great Effort Today!';
  if (accuracy >= 90) {
    headline = 'Superstar Focus! Outstanding Precision!';
  } else if (accuracy >= 75) {
    headline = 'Strong Rhythm & Concentration!';
  } else if (accuracy >= 60) {
    headline = 'Steady Practice Session!';
  }

  // 2. Supportive, non-labeling Reflections
  const observations = [];

  if (gameId === 'goNoGo') {
    if (commissionErrors === 0) {
      observations.push('Calm self-control: Zero taps on red hold signals.');
    } else if (commissionErrors <= 2) {
      observations.push(`Steady self-control: Only ${commissionErrors} extra tap${commissionErrors > 1 ? 's' : ''} on hold signals.`);
    } else {
      observations.push(`${commissionErrors} extra taps on hold signals—pausing for a beat before tapping makes hold rounds easier to spot.`);
    }
  }

  if (gameId === 'ruleSwitch') {
    if (ruleSwitchErrors === 0) {
      observations.push('Flexible thinking: Adapted smoothly whenever the sorting rule changed.');
    } else {
      observations.push(`${ruleSwitchErrors} rule-transition slip${ruleSwitchErrors > 1 ? 's' : ''} right after a switch—normal when adapting to a new rule.`);
    }
  }

  if (gameId === 'calmMaze') {
    if (hintsUsed === 0) {
      observations.push('Independent planning: Navigated every path without needing a hint.');
    } else {
      observations.push(`Thoughtful pacing: Used ${hintsUsed} gentle path hint${hintsUsed > 1 ? 's' : ''} along the way.`);
    }
  }

  if (gameId === 'focusTimer') {
    const checkIns = specific.checkIns ?? 0;
    observations.push(
      `Completed a calm ${duration}s breathing interval with ${checkIns} gentle focus check-in${checkIns === 1 ? '' : 's'}.`
    );
  }

  if (averageReactionTime !== null && averageReactionTime > 0) {
    if (averageReactionTime < 450) {
      observations.push(`Quick response pace: Average reaction time of ${averageReactionTime}ms.`);
    } else if (averageReactionTime < 700) {
      observations.push(`Balanced and steady pace: Average reaction time of ${averageReactionTime}ms.`);
    } else {
      observations.push(`Calm, unhurried response pace: Average reaction time of ${averageReactionTime}ms.`);
    }
  }

  if (bestStreak >= 5) {
    observations.push(`Consistent rhythm: Built an unbroken streak of ${bestStreak} matches.`);
  }

  if (omissionErrors > 2) {
    observations.push(`${omissionErrors} targets floated by—taking a calm breath between targets helps spot the next ones.`);
  }

  if (observations.length === 0) {
    observations.push('Completed the full practice calmly from start to finish.');
  }

  // 3. Recommended Next Activity
  const nextSuggestions = {
    quickTap: 'Try Go / No-Go next to practice quick visual responses alongside calm pauses.',
    goNoGo: 'Try Pattern Sequence next to practice memory and auditory recall.',
    patternSequence: 'Try Trail Tracker next to practice careful visual scanning.',
    trailTracker: 'Try Memory Match next to build spatial recall.',
    memoryMatch: 'Try Rule Switch next to practice flexible thinking.',
    ruleSwitch: 'Try Calm Maze next for unhurried path planning.',
    calmMaze: 'Try the Focus Timer for a peaceful breathing cooldown.',
    focusTimer: 'Wonderful calming session! Feel free to conclude today\'s practice.'
  };

  const starsEarned = calculateSessionStars(session);

  return {
    gameId,
    gameName,
    gameTitle,
    headline,
    score,
    starsEarned,
    accuracy,
    correctResponses,
    incorrectResponses,
    averageReactionTime,
    avgReactionTimeMs,
    currentLevel,
    nextRecommendedLevel,
    level: currentLevel,
    duration,
    durationSeconds: duration,
    observations,
    recommendedNextActivity:
      nextSuggestions[gameId] || 'Continue with another short round or take a peaceful 5-minute break.',
    generatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };
}

/**
 * Generates an aggregated multi-game weekly caregiver summary
 */
export function generateWeeklySummary(sessions = []) {
  if (sessions.length === 0) {
    return {
      totalSessions: 0,
      totalDurationMinutes: 0,
      averageAccuracy: 0,
      strongestGame: 'N/A',
      primaryFocusArea: 'Begin regular practice to see trends.'
    };
  }

  const totalSessions = sessions.length;
  const totalDurationMinutes = Math.round(
    sessions.reduce((acc, s) => acc + (s.durationSeconds || 60), 0) / 60
  );

  const avgAccuracy = Math.round(
    sessions.reduce((acc, s) => acc + (s.accuracy || 0), 0) / totalSessions
  );

  const gameStats = {};
  sessions.forEach((s) => {
    if (!gameStats[s.gameId]) {
      gameStats[s.gameId] = { totalAcc: 0, count: 0 };
    }
    gameStats[s.gameId].totalAcc += s.accuracy || 0;
    gameStats[s.gameId].count += 1;
  });

  let strongestGame = 'quickTap';
  let highestGameAvg = -1;
  for (const [gId, stats] of Object.entries(gameStats)) {
    const avg = stats.totalAcc / stats.count;
    if (avg > highestGameAvg) {
      highestGameAvg = avg;
      strongestGame = gId;
    }
  }

  return {
    totalSessions,
    totalDurationMinutes,
    averageAccuracy: avgAccuracy,
    strongestGame: GAME_TITLES_WITH_SKILL[strongestGame] || strongestGame,
    primaryFocusArea:
      avgAccuracy < 70
        ? 'Focus on practicing at Level 1 or 2 with shorter, calmer sessions.'
        : 'Great progress! Continue maintaining regular 10-minute daily practice.'
  };
}
