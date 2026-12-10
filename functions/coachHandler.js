import {
  validateCoachRequest,
  anonymizeMetricsForAI
} from './coachValidation.js';
import { CoachRateLimiter } from './coachRateLimiter.js';
import { CoachBackendError, requestOpenAICoach } from './coachService.js';

const defaultLimiter = new CoachRateLimiter({ maxRequests: 15, windowMs: 10 * 60 * 1000 });

export function buildInsufficientDataResponse(dateRange = '7d') {
  return {
    insufficientData: true,
    weeklySummary: 'There are no completed practice sessions in this period yet.',
    strengths: [],
    practiceOpportunities: [
      'Complete at least one activity in Child Mode so Luma AI Coach can analyze real pacing and accuracy.'
    ],
    recommendedGames: [
      {
        gameId: 'focusTimer',
        gameName: 'Focus Timer',
        reason: 'A gentle starting activity to build a calm studio routine.'
      }
    ],
    explanation:
      'Luma AI Coach only summarizes verified completed sessions. Once at least one activity is completed, ask questions or generate tailored weekly reflections here.',
    confidenceOrDataLimitations: `No completed sessions found for the selected range (${dateRange}).`,
    suggestedQuestions: [
      'Which game should we practise next?',
      'Which activities have shown improvement?',
      'How has practice consistency changed this week?',
      'Which games have not been played recently?'
    ]
  };
}

/**
 * Pure, dependency-injected Cloud Function business logic.
 * - Verifies Firebase Auth context (never accepts client-supplied UID).
 * - Enforces per-UID rate limit.
 * - Fetches ONLY the authenticated user's own sessions & adaptive levels.
 * - Strips PII before calling OpenAI.
 */
export async function handleCoachRequest(
  { auth, data },
  {
    fetchUserSessionsAndLevels,
    apiKey = process.env.OPENAI_API_KEY,
    rateLimiter = defaultLimiter,
    aiRequester = requestOpenAICoach,
    referenceDate = new Date()
  }
) {
  if (!auth || !auth.uid || typeof auth.uid !== 'string') {
    throw new CoachBackendError(
      'unauthenticated',
      'Please sign in with a valid account to use Luma AI Coach.'
    );
  }

  const verifiedUid = auth.uid;

  const requestCheck = validateCoachRequest(data);
  if (!requestCheck.valid) {
    throw new CoachBackendError(
      requestCheck.code || 'invalid-argument',
      requestCheck.message
    );
  }

  let rateCheck;
  try {
    rateCheck = await rateLimiter.checkAndConsume(verifiedUid);
  } catch {
    throw new CoachBackendError(
      'unavailable',
      'Unable to verify AI Coach request quota right now. Please try again shortly.'
    );
  }
  if (!rateCheck?.allowed) {
    throw new CoachBackendError(
      'resource-exhausted',
      `Too many AI Coach requests. Please wait ${rateCheck?.retryAfterSeconds || 60}s before trying again.`
    );
  }

  const { sessions, levelsMap } = await fetchUserSessionsAndLevels(verifiedUid);
  const anonymizedMetrics = anonymizeMetricsForAI(
    sessions,
    levelsMap,
    requestCheck.dateRange,
    referenceDate
  );

  // Do not waste AI calls or fabricate insights when no completed sessions exist
  const hasAnyCompleted =
    anonymizedMetrics.totalCompletedSessions > 0 ||
    anonymizedMetrics.perGameSummary.some((g) => g.totalCompletedSessionsAllTime > 0);

  if (!hasAnyCompleted) {
    return buildInsufficientDataResponse(requestCheck.dateRange);
  }

  const aiResponse = await aiRequester({
    apiKey,
    anonymizedMetrics,
    question: requestCheck.question,
    mode: requestCheck.mode
  });

  return {
    insufficientData: false,
    ...aiResponse
  };
}
