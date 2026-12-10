/**
 * Adaptive Difficulty Engine
 * Dynamically scales challenge based on recent performance to maintain the "Zone of Proximal Development":
 * Not too easy (prevents boredom), not too hard (prevents frustration).
 */

export const LEVEL_MIN = 1;
export const LEVEL_MAX = 5;

function clampLevel(level) {
  const num = Number(level);
  if (!Number.isFinite(num)) return LEVEL_MIN;
  return Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, Math.round(num)));
}

function sanitizeAccuracy(acc) {
  const num = Number(acc);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, num));
}

/**
 * Version 1: Instant Single-Session Rule-Based Decision
 */
export function calculateNextLevelV1(currentLevel, accuracy) {
  const safeLevel = clampLevel(currentLevel);
  const safeAcc = sanitizeAccuracy(accuracy);
  if (safeAcc === null) return safeLevel;

  let nextLevel = safeLevel;

  if (safeAcc >= 90) {
    nextLevel = safeLevel + 1;
  } else if (safeAcc < 60) {
    nextLevel = safeLevel - 1;
  }

  return clampLevel(nextLevel);
}

/**
 * Version 2: Smoothed Moving Average Engine (SMA)
 * Takes recent session history (last 3-5 sessions) to avoid rapid oscillation.
 * @param {number} currentLevel Current difficulty level (1-5)
 * @param {number} currentAccuracy Accuracy of just-completed session (0-100)
 * @param {Array<number>} previousAccuracies Array of recent historical accuracies (e.g. [80, 85, 92])
 * @returns {{ nextLevel: number, smoothedAccuracy: number, change: 'increased' | 'maintained' | 'decreased' }}
 */
export function calculateNextLevelV2(currentLevel, currentAccuracy, previousAccuracies = []) {
  const safeLevel = clampLevel(currentLevel);
  const safeCurrentAcc = sanitizeAccuracy(currentAccuracy);

  if (safeCurrentAcc === null) {
    return {
      nextLevel: safeLevel,
      smoothedAccuracy: 0,
      change: 'maintained'
    };
  }

  const validPrevious = Array.isArray(previousAccuracies)
    ? previousAccuracies.map(sanitizeAccuracy).filter((v) => v !== null)
    : [];

  const windowAccuracies = [...validPrevious.slice(-4), safeCurrentAcc];
  const sum = windowAccuracies.reduce((acc, val) => acc + val, 0);
  const smoothedAccuracy = Number((sum / windowAccuracies.length).toFixed(1));

  let nextLevel = safeLevel;

  if (smoothedAccuracy >= 85 && safeCurrentAcc >= 80) {
    nextLevel = Math.min(LEVEL_MAX, safeLevel + 1);
  } else if (smoothedAccuracy < 60) {
    nextLevel = Math.max(LEVEL_MIN, safeLevel - 1);
  }

  let change = 'maintained';
  if (nextLevel > safeLevel) change = 'increased';
  else if (nextLevel < safeLevel) change = 'decreased';

  return {
    nextLevel,
    smoothedAccuracy,
    change
  };
}

/**
 * Evaluate difficulty transition strictly for completed sessions of the same gameId.
 */
export function evaluateAdaptiveProgression(currentLevel, session, priorSameGameSessions = []) {
  const safeLevel = clampLevel(currentLevel);
  if (!session || session.completionStatus === 'incomplete') {
    return {
      nextLevel: safeLevel,
      smoothedAccuracy: sanitizeAccuracy(session?.accuracy) ?? 0,
      change: 'maintained',
      applied: false
    };
  }

  const sameGameHistory = priorSameGameSessions
    .filter((s) => s && s.gameId === session.gameId && s.completionStatus !== 'incomplete')
    .map((s) => s.accuracy);

  const result = calculateNextLevelV2(safeLevel, session.accuracy, sameGameHistory);
  return {
    ...result,
    applied: true
  };
}

/**
 * Game Parameter Profiles per Level (1 through 5) across all 8 games
 */
export const GAME_PROFILES = {
  quickTap: {
    1: { targetDurationMs: 1400, spawnIntervalMs: 1600, targetRadiusPx: 75, targetCount: 10 },
    2: { targetDurationMs: 1200, spawnIntervalMs: 1400, targetRadiusPx: 65, targetCount: 12 },
    3: { targetDurationMs: 1000, spawnIntervalMs: 1200, targetRadiusPx: 58, targetCount: 15 },
    4: { targetDurationMs: 850,  spawnIntervalMs: 1000, targetRadiusPx: 50, targetCount: 18 },
    5: { targetDurationMs: 700,  spawnIntervalMs: 850,  targetRadiusPx: 45, targetCount: 20 },
  },
  goNoGo: {
    1: { stimulusDurationMs: 1300, isiMs: 1000, noGoProbability: 0.20, totalRounds: 15 },
    2: { stimulusDurationMs: 1100, isiMs: 900,  noGoProbability: 0.25, totalRounds: 18 },
    3: { stimulusDurationMs: 900,  isiMs: 800,  noGoProbability: 0.28, totalRounds: 20 },
    4: { stimulusDurationMs: 750,  isiMs: 700,  noGoProbability: 0.30, totalRounds: 24 },
    5: { stimulusDurationMs: 650,  isiMs: 600,  noGoProbability: 0.35, totalRounds: 28 },
  },
  patternSequence: {
    1: { sequenceLength: 3, flashSpeedMs: 600, padCount: 3 },
    2: { sequenceLength: 4, flashSpeedMs: 550, padCount: 4 },
    3: { sequenceLength: 5, flashSpeedMs: 500, padCount: 4 },
    4: { sequenceLength: 6, flashSpeedMs: 450, padCount: 4 },
    5: { sequenceLength: 7, flashSpeedMs: 380, padCount: 4 },
  },
  memoryMatch: {
    1: { rows: 2, cols: 2, totalPairs: 2, peekTimeSeconds: 2 },
    2: { rows: 2, cols: 3, totalPairs: 3, peekTimeSeconds: 2 },
    3: { rows: 2, cols: 4, totalPairs: 4, peekTimeSeconds: 1 },
    4: { rows: 3, cols: 4, totalPairs: 6, peekTimeSeconds: 1 },
    5: { rows: 4, cols: 4, totalPairs: 8, peekTimeSeconds: 0 },
  },
  focusTimer: {
    1: { durationMinutes: 1, breathPacingSeconds: 5, checkpointPrompts: 1 },
    2: { durationMinutes: 2, breathPacingSeconds: 6, checkpointPrompts: 2 },
    3: { durationMinutes: 3, breathPacingSeconds: 6, checkpointPrompts: 2 },
    4: { durationMinutes: 4, breathPacingSeconds: 7, checkpointPrompts: 3 },
    5: { durationMinutes: 5, breathPacingSeconds: 7, checkpointPrompts: 3 },
  },
  trailTracker: {
    1: { totalRounds: 3, gridCols: 3, totalItems: 9, targetsPerRound: 2, colorDistractorMatch: false },
    2: { totalRounds: 3, gridCols: 4, totalItems: 12, targetsPerRound: 2, colorDistractorMatch: false },
    3: { totalRounds: 4, gridCols: 4, totalItems: 16, targetsPerRound: 3, colorDistractorMatch: true },
    4: { totalRounds: 4, gridCols: 5, totalItems: 20, targetsPerRound: 3, colorDistractorMatch: true },
    5: { totalRounds: 5, gridCols: 5, totalItems: 25, targetsPerRound: 4, colorDistractorMatch: true },
  },
  ruleSwitch: {
    1: { totalTrials: 8,  switchEvery: 4, binCount: 2, allowMixedRules: false },
    2: { totalTrials: 10, switchEvery: 5, binCount: 2, allowMixedRules: true },
    3: { totalTrials: 12, switchEvery: 4, binCount: 2, allowMixedRules: true },
    4: { totalTrials: 14, switchEvery: 3, binCount: 2, allowMixedRules: true },
    5: { totalTrials: 16, switchEvery: 2, binCount: 2, allowMixedRules: true },
  },
  calmMaze: {
    1: { rounds: 2, gridSize: 5, obstacleRatio: 0.16, hintLimit: 3 },
    2: { rounds: 2, gridSize: 6, obstacleRatio: 0.20, hintLimit: 3 },
    3: { rounds: 2, gridSize: 7, obstacleRatio: 0.24, hintLimit: 2 },
    4: { rounds: 3, gridSize: 7, obstacleRatio: 0.26, hintLimit: 2 },
    5: { rounds: 3, gridSize: 9, obstacleRatio: 0.28, hintLimit: 2 },
  }
};

export function getGameConfig(gameId, level = 1) {
  const clampedLevel = Math.max(LEVEL_MIN, Math.min(LEVEL_MAX, level));
  return GAME_PROFILES[gameId]?.[clampedLevel] || null;
}
