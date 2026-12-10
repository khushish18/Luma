/**
 * Strict Request Validation, Anonymized Session Summarization & Structured AI Response Validation
 * Shared between Firebase Cloud Functions and automated security tests.
 */

export const ALLOWED_GAME_META = {
  quickTap: 'Quick Tap',
  goNoGo: 'Go / No-Go',
  patternSequence: 'Pattern Sequence',
  memoryMatch: 'Memory Match',
  focusTimer: 'Focus Timer',
  trailTracker: 'Trail Tracker',
  ruleSwitch: 'Rule Switch',
  calmMaze: 'Calm Maze'
};

export const ALLOWED_GAME_IDS = Object.keys(ALLOWED_GAME_META);
const ALLOWED_DATE_RANGES = new Set(['7d', '30d', 'all']);
const MAX_PAYLOAD_BYTES = 4096;
const MAX_QUESTION_LENGTH = 400;

const CLINICAL_CLAIM_PATTERN =
  /\b(diagnos(e|is|ing|tic)|adhd\s+severity|cure|treat(s|ing|ment)?|prescrib(e|ing)|psychiatric|mental\s+disorder|clinical\s+improvement)\b/i;

export function stripHtmlTags(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, '').trim();
}

export function validateCoachRequest(rawData) {
  if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
    return { valid: false, message: 'Invalid request format.' };
  }

  // Enforce strict payload size bound
  let serializedSize = 0;
  try {
    serializedSize = new TextEncoder().encode(JSON.stringify(rawData)).length;
  } catch {
    return { valid: false, message: 'Unreadable request payload.' };
  }
  if (serializedSize > MAX_PAYLOAD_BYTES) {
    return { valid: false, message: 'Request exceeds maximum allowed size.' };
  }

  // Reject explicit cross-user spoofing attempts
  if (rawData.targetUid !== undefined || rawData.userId !== undefined || rawData.uid !== undefined) {
    return {
      valid: false,
      code: 'permission-denied',
      message: 'Account identifier cannot be supplied by client requests.'
    };
  }

  const mode = rawData.mode === 'ask' ? 'ask' : 'insights';
  const dateRange = ALLOWED_DATE_RANGES.has(rawData.dateRange) ? rawData.dateRange : '7d';

  let question = '';
  if (mode === 'ask') {
    question = stripHtmlTags(String(rawData.question || '')).slice(0, MAX_QUESTION_LENGTH);
    if (question.length < 3) {
      return { valid: false, message: 'Please enter a brief question for Luma AI Coach.' };
    }
  }

  return {
    valid: true,
    mode,
    dateRange,
    question
  };
}

/**
 * Strip all PII (names, emails, UIDs, webcam data) and produce minimal aggregate telemetry
 * from valid completed sessions only.
 */
export function anonymizeMetricsForAI(
  sessions = [],
  levelsMap = {},
  dateRange = '7d',
  referenceDate = new Date()
) {
  const completed = Array.isArray(sessions)
    ? sessions.filter((s) => s && s.completionStatus !== 'incomplete' && ALLOWED_GAME_IDS.includes(s.gameId))
    : [];

  const filterByDays = (list, days, offsetDays = 0) => {
    const end = new Date(referenceDate);
    end.setDate(end.getDate() - offsetDays);
    end.setHours(23, 59, 59, 999);

    const start = new Date(referenceDate);
    start.setDate(start.getDate() - (days - 1 + offsetDays));
    start.setHours(0, 0, 0, 0);

    return list.filter((s) => {
      const dt = new Date(s.completedAt || s.timestamp);
      return !Number.isNaN(dt.getTime()) && dt.getTime() >= start.getTime() && dt.getTime() <= end.getTime();
    });
  };

  const scoped =
    dateRange === '7d'
      ? filterByDays(completed, 7)
      : dateRange === '30d'
      ? filterByDays(completed, 30)
      : completed;

  const previousWeek = dateRange === '7d' ? filterByDays(completed, 7, 7) : [];

  const totalCompletedSessions = scoped.length;
  const totalPracticeSeconds = scoped.reduce((sum, s) => {
    const d = Number(s.duration ?? s.durationSeconds);
    return sum + (Number.isFinite(d) && d > 0 ? d : 0);
  }, 0);
  const totalPracticeMinutes =
    totalPracticeSeconds > 0 ? Math.max(1, Math.round(totalPracticeSeconds / 60)) : 0;

  const averageAccuracy =
    totalCompletedSessions > 0
      ? Math.round(
          scoped.reduce(
            (sum, s) => sum + (Number.isFinite(Number(s.accuracy)) ? Number(s.accuracy) : 0),
            0
          ) / totalCompletedSessions
        )
      : null;

  // Per-game anonymized metrics
  const perGameSummary = ALLOWED_GAME_IDS.map((gameId) => {
    const allGameRuns = completed
      .filter((s) => s.gameId === gameId)
      .sort(
        (a, b) =>
          new Date(a.completedAt || a.timestamp) - new Date(b.completedAt || b.timestamp)
      );
    const scopedGameRuns = scoped.filter((s) => s.gameId === gameId);
    const currentLevel = Math.max(
      1,
      Math.min(5, Number(levelsMap?.[gameId] ?? allGameRuns[allGameRuns.length - 1]?.difficultyLevel ?? 1) || 1)
    );

    const avgAccuracy =
      scopedGameRuns.length > 0
        ? Math.round(
            scopedGameRuns.reduce((sum, s) => sum + (Number(s.accuracy) || 0), 0) /
              scopedGameRuns.length
          )
        : null;

    const latestRun = allGameRuns[allGameRuns.length - 1] || null;
    const latestAccuracy = latestRun ? Number(latestRun.accuracy ?? 0) : null;
    const previousRun = allGameRuns.length >= 2 ? allGameRuns[allGameRuns.length - 2] : null;
    const previousAccuracy = previousRun ? Number(previousRun.accuracy ?? 0) : null;

    let daysSinceLastPlayed = null;
    if (latestRun) {
      const dt = new Date(latestRun.completedAt || latestRun.timestamp);
      if (!Number.isNaN(dt.getTime())) {
        daysSinceLastPlayed = Math.max(
          0,
          Math.floor((referenceDate.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24))
        );
      }
    }

    return {
      gameId,
      gameName: ALLOWED_GAME_META[gameId],
      completedSessionsInPeriod: scopedGameRuns.length,
      totalCompletedSessionsAllTime: allGameRuns.length,
      currentLevel,
      averageAccuracy: avgAccuracy,
      latestAccuracy,
      previousAccuracy,
      daysSinceLastPlayed
    };
  });

  // Compute consecutive active days across completed history
  const dayKeys = new Set();
  for (const s of completed) {
    const d = new Date(s.completedAt || s.timestamp);
    if (!Number.isNaN(d.getTime())) {
      dayKeys.add(`${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`);
    }
  }

  return {
    dateRange,
    totalCompletedSessions,
    totalPracticeMinutes,
    averageAccuracy,
    activeDaysAllTime: dayKeys.size,
    previousWeekCompletedSessions: previousWeek.length > 0 ? previousWeek.length : null,
    perGameSummary
  };
}

function sanitizeText(val, maxLen = 450) {
  const clean = stripHtmlTags(String(val || '')).slice(0, maxLen);
  if (!clean) return '';
  if (CLINICAL_CLAIM_PATTERN.test(clean)) {
    return 'Practice insights focus on activity pacing and consistency rather than clinical evaluation.';
  }
  return clean;
}

function sanitizeStringList(arr, maxItems = 4, maxLen = 220) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const item of arr) {
    const clean = sanitizeText(item, maxLen);
    if (clean) out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

/**
 * Parse and strictly validate structured JSON model responses before returning to client UI.
 */
export function validateAndNormalizeCoachResponse(rawOutput) {
  let parsed = rawOutput;
  if (typeof rawOutput === 'string') {
    const cleaned = rawOutput
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '');
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      throw new Error('INVALID_MODEL_RESPONSE');
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('INVALID_MODEL_RESPONSE');
  }

  const weeklySummary = sanitizeText(parsed.weeklySummary, 600);
  const explanation = sanitizeText(parsed.explanation, 700);
  if (!weeklySummary && !explanation) {
    throw new Error('INVALID_MODEL_RESPONSE');
  }

  const strengths = sanitizeStringList(parsed.strengths, 5, 220);
  const practiceOpportunities = sanitizeStringList(parsed.practiceOpportunities, 5, 220);
  const confidenceOrDataLimitations =
    sanitizeText(parsed.confidenceOrDataLimitations, 320) ||
    'Based strictly on recorded completed practice sessions; adaptive levels remain advisory.';
  const suggestedQuestions = sanitizeStringList(parsed.suggestedQuestions, 4, 140);

  const recommendedGames = [];
  const seenGames = new Set();
  if (Array.isArray(parsed.recommendedGames)) {
    for (const rec of parsed.recommendedGames) {
      if (!rec || typeof rec !== 'object') continue;
      const gameId = String(rec.gameId || '').trim();
      if (!ALLOWED_GAME_IDS.includes(gameId) || seenGames.has(gameId)) continue;
      seenGames.add(gameId);
      const reason = sanitizeText(rec.reason, 240);
      if (!reason) continue;
      recommendedGames.push({
        gameId,
        gameName: ALLOWED_GAME_META[gameId],
        reason
      });
      if (recommendedGames.length >= 3) break;
    }
  }

  return {
    weeklySummary: weeklySummary || explanation,
    strengths,
    practiceOpportunities,
    recommendedGames,
    explanation: explanation || weeklySummary,
    confidenceOrDataLimitations,
    suggestedQuestions
  };
}
