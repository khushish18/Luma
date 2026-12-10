/**
 * Real-time Metrics Collector & Analyzer
 * Computes standardized neuropsychological and gameplay metrics across all 8 Luma activities:
 * - Standardized session fields (sessionId, gameId, gameName, score, correct/incorrect, accuracy, RT, duration, difficultyLevel, timestamps, completionStatus, gameSpecificMetrics)
 * - Pause-aware active duration tracking
 * - Safe handling of zero-response or invalid measurements (no NaN / Infinity)
 */

export const GAME_DISPLAY_NAMES = {
  quickTap: 'Quick Tap',
  goNoGo: 'Go / No-Go',
  patternSequence: 'Pattern Sequence',
  memoryMatch: 'Memory Match',
  focusTimer: 'Focus Timer',
  trailTracker: 'Trail Tracker',
  ruleSwitch: 'Rule Switch',
  calmMaze: 'Calm Maze'
};

export const GAME_SPECIFIC_KEYS = {
  goNoGo: ['commissionErrors', 'omissionErrors'],
  patternSequence: ['sequenceLength', 'recallAccuracy'],
  memoryMatch: ['pairsMatched', 'movesCount'],
  quickTap: ['targetsHit', 'missedTargets', 'streak'],
  focusTimer: ['completedIntervals', 'checkIns'],
  trailTracker: ['targetsFound', 'missedTargets'],
  ruleSwitch: ['ruleSwitchErrors', 'successfulSwitches'],
  calmMaze: ['completedMaze', 'hintsUsed', 'completionTime']
};

export const NON_REACTION_TIME_GAMES = new Set(['focusTimer', 'calmMaze']);

export function pickRelevantGameMetrics(gameId, raw = {}) {
  const allowed = GAME_SPECIFIC_KEYS[gameId];
  if (!allowed) return {};
  const result = {};
  for (const key of allowed) {
    if (raw[key] !== undefined) {
      result[key] = raw[key];
    }
  }
  return result;
}

export function createSessionId() {
  return `sess_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

export function normalizeSessionRecord(sessionData = {}, userId = null) {
  const gameId = sessionData.gameId || 'unknown';
  const resolvedUserId = sessionData.userId || sessionData.uid || userId || 'guest';
  const sessionId = sessionData.sessionId || createSessionId();
  const difficultyLevel = Math.max(
    1,
    Math.min(5, Number(sessionData.difficultyLevel ?? sessionData.level ?? 1) || 1)
  );
  const gameName =
    sessionData.gameName || GAME_DISPLAY_NAMES[gameId] || sessionData.gameTitle || gameId;

  const correctResponses = Math.max(
    0,
    Number(sessionData.correctResponses ?? sessionData.correct ?? 0) || 0
  );
  const incorrectResponses = Math.max(
    0,
    Number(sessionData.incorrectResponses ?? sessionData.incorrect ?? 0) || 0
  );

  const rawAccuracy = Number(sessionData.accuracy);
  const accuracy = Number.isFinite(rawAccuracy)
    ? Math.max(0, Math.min(100, Number(rawAccuracy.toFixed(1))))
    : 0;

  const rawRt = sessionData.averageReactionTime ?? sessionData.avgReactionTimeMs;
  const averageReactionTime =
    !NON_REACTION_TIME_GAMES.has(gameId) &&
    rawRt !== null &&
    rawRt !== undefined &&
    Number.isFinite(Number(rawRt)) &&
    Number(rawRt) > 0
      ? Math.round(Number(rawRt))
      : null;

  const completionStatus =
    sessionData.completionStatus === 'incomplete' ? 'incomplete' : 'completed';

  const rawDuration = sessionData.duration ?? sessionData.durationSeconds;
  const duration =
    rawDuration !== undefined && rawDuration !== null && Number.isFinite(Number(rawDuration))
      ? Math.max(completionStatus === 'completed' ? 1 : 0, Math.round(Number(rawDuration)))
      : completionStatus === 'completed'
      ? 1
      : 0;

  const rawScore = Number(sessionData.score);
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.round(rawScore)) : 0;

  const completedAt = sessionData.completedAt || sessionData.timestamp || new Date().toISOString();
  const startedAt = sessionData.startedAt || completedAt;

  const mergedSpecificSource = {
    ...sessionData,
    ...(sessionData.gameSpecificMetrics || {})
  };
  const gameSpecificMetrics = pickRelevantGameMetrics(gameId, mergedSpecificSource);

  return {
    ...sessionData,
    sessionId,
    userId: resolvedUserId,
    uid: resolvedUserId,
    gameId,
    gameName,
    gameTitle: sessionData.gameTitle || gameName,
    score,
    correctResponses,
    incorrectResponses,
    correct: correctResponses,
    incorrect: incorrectResponses,
    accuracy,
    averageReactionTime,
    avgReactionTimeMs: averageReactionTime ?? 0,
    duration,
    durationSeconds: duration,
    difficultyLevel,
    level: difficultyLevel,
    startedAt,
    completedAt,
    timestamp: completedAt,
    completionStatus,
    gameSpecificMetrics
  };
}

export class SessionMetricsTracker {
  constructor(gameId, level = 1) {
    this.sessionId = createSessionId();
    this.gameId = gameId;
    this.level = Math.max(1, Math.min(5, Number(level) || 1));
    this.startTime = performance.now();
    this.startedAt = new Date().toISOString();
    this.endTime = null;

    this.isPaused = false;
    this.pausedAt = null;
    this.totalPausedMs = 0;

    this.correct = 0;
    this.incorrect = 0;
    this.commissionErrors = 0;
    this.omissionErrors = 0;

    this.reactionTimes = []; // valid positive finite ms
    this.currentStreak = 0;
    this.bestStreak = 0;

    this.facePresenceSamples = []; // { timestamp, present: boolean }
  }

  pause() {
    if (this.isPaused) return;
    this.isPaused = true;
    this.pausedAt = performance.now();
  }

  resume() {
    if (!this.isPaused) return;
    const now = performance.now();
    if (this.pausedAt !== null && Number.isFinite(this.pausedAt)) {
      this.totalPausedMs += Math.max(0, now - this.pausedAt);
    }
    this.pausedAt = null;
    this.isPaused = false;
  }

  recordHit(reactionTimeMs = null) {
    this.correct += 1;
    this.currentStreak += 1;
    if (this.currentStreak > this.bestStreak) {
      this.bestStreak = this.currentStreak;
    }
    if (
      !NON_REACTION_TIME_GAMES.has(this.gameId) &&
      reactionTimeMs !== null &&
      reactionTimeMs !== undefined &&
      typeof reactionTimeMs === 'number' &&
      Number.isFinite(reactionTimeMs) &&
      reactionTimeMs >= 0
    ) {
      this.reactionTimes.push(reactionTimeMs);
    }
  }

  recordCommissionError(reactionTimeMs = null) {
    this.incorrect += 1;
    this.commissionErrors += 1;
    this.currentStreak = 0;
    if (
      !NON_REACTION_TIME_GAMES.has(this.gameId) &&
      reactionTimeMs !== null &&
      reactionTimeMs !== undefined &&
      typeof reactionTimeMs === 'number' &&
      Number.isFinite(reactionTimeMs) &&
      reactionTimeMs >= 0
    ) {
      this.reactionTimes.push(reactionTimeMs);
    }
  }

  recordOmissionError() {
    this.incorrect += 1;
    this.omissionErrors += 1;
    this.currentStreak = 0;
  }

  recordGeneralMiss() {
    this.incorrect += 1;
    this.currentStreak = 0;
  }

  recordFacePresence(present) {
    this.facePresenceSamples.push({
      timestamp: performance.now(),
      present: Boolean(present)
    });
  }

  getSummary(options = {}) {
    const completionStatus =
      options.completionStatus === 'incomplete' ? 'incomplete' : 'completed';

    this.endTime = performance.now();
    let effectivePausedMs = this.totalPausedMs;
    if (this.isPaused && this.pausedAt !== null && Number.isFinite(this.pausedAt)) {
      effectivePausedMs += Math.max(0, this.endTime - this.pausedAt);
    }

    const activeElapsedMs = Math.max(0, this.endTime - this.startTime - effectivePausedMs);
    const duration =
      completionStatus === 'completed'
        ? Math.max(1, Math.round(activeElapsedMs / 1000))
        : Math.max(0, Math.round(activeElapsedMs / 1000));

    const totalEvents = this.correct + this.incorrect;
    const accuracy =
      totalEvents > 0
        ? Math.max(0, Math.min(100, Number(((this.correct / totalEvents) * 100).toFixed(1))))
        : 0;

    // Mean Reaction Time & Variability (null when activity is non-RT or no valid timed samples exist)
    let averageReactionTime = null;
    let avgReactionTimeMs = 0;
    let rtVariabilityMs = 0;

    if (!NON_REACTION_TIME_GAMES.has(this.gameId) && this.reactionTimes.length > 0) {
      const sum = this.reactionTimes.reduce((acc, val) => acc + val, 0);
      const mean = Math.round(sum / this.reactionTimes.length);
      if (Number.isFinite(mean) && mean > 0) {
        averageReactionTime = mean;
        avgReactionTimeMs = mean;
        const variance =
          this.reactionTimes.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) /
          this.reactionTimes.length;
        rtVariabilityMs = Number.isFinite(variance) ? Math.round(Math.sqrt(variance)) : 0;
      } else if (mean === 0 && this.reactionTimes.length > 0) {
        averageReactionTime = 0;
        avgReactionTimeMs = 0;
      }
    }

    // Face presence ratio (if enabled)
    let facePresenceRatio = null;
    if (this.facePresenceSamples.length > 0) {
      const presentCount = this.facePresenceSamples.filter((s) => s.present).length;
      facePresenceRatio = Number(((presentCount / this.facePresenceSamples.length) * 100).toFixed(1));
    }

    const score = Math.max(
      0,
      this.correct * 100 + this.bestStreak * 25 - this.commissionErrors * 30
    );

    const completedAt = new Date().toISOString();
    const rawSpecific = {
      commissionErrors: this.commissionErrors,
      omissionErrors: this.omissionErrors,
      streak: this.bestStreak,
      targetsHit: this.correct,
      missedTargets: this.omissionErrors,
      ...(options.gameSpecificMetrics || {})
    };
    const gameSpecificMetrics = pickRelevantGameMetrics(this.gameId, rawSpecific);

    return {
      sessionId: this.sessionId,
      gameId: this.gameId,
      gameName: GAME_DISPLAY_NAMES[this.gameId] || this.gameId,
      difficultyLevel: this.level,
      level: this.level,
      score,
      correctResponses: this.correct,
      incorrectResponses: this.incorrect,
      correct: this.correct,
      incorrect: this.incorrect,
      commissionErrors: this.commissionErrors,
      omissionErrors: this.omissionErrors,
      totalEvents,
      accuracy,
      averageReactionTime,
      avgReactionTimeMs,
      rtVariabilityMs,
      currentStreak: this.currentStreak,
      bestStreak: this.bestStreak,
      duration,
      durationSeconds: duration,
      startedAt: this.startedAt,
      completedAt,
      timestamp: completedAt,
      completionStatus,
      facePresenceRatio,
      gameSpecificMetrics,
      ...gameSpecificMetrics
    };
  }

  getIncompleteSummary(gameSpecificMetrics = {}) {
    return this.getSummary({ completionStatus: 'incomplete', gameSpecificMetrics });
  }
}
