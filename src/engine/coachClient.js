import { GAME_DISPLAY_NAMES } from './metrics';

export const DEFAULT_COACH_QUESTIONS = [
  'Which game should we practise next?',
  'Which activities have shown improvement?',
  'How has practice consistency changed this week?',
  'Which games have not been played recently?'
];

export class CoachClientError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function stripHtml(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/<[^>]*>/g, '').trim();
}

export function validateCoachUiResponse(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new CoachClientError(
      'invalid-response',
      'Luma AI Coach returned an unexpected response format. Please try again.'
    );
  }

  const weeklySummary = stripHtml(payload.weeklySummary);
  const explanation = stripHtml(payload.explanation);
  if (!weeklySummary && !explanation) {
    throw new CoachClientError(
      'invalid-response',
      'Luma AI Coach response was incomplete. Please try again.'
    );
  }

  const sanitizeList = (list, limit = 5) =>
    Array.isArray(list)
      ? list.map((s) => stripHtml(s)).filter(Boolean).slice(0, limit)
      : [];

  const recommendedGames = [];
  const seen = new Set();
  if (Array.isArray(payload.recommendedGames)) {
    for (const rec of payload.recommendedGames) {
      if (!rec || typeof rec !== 'object') continue;
      const gameId = String(rec.gameId || '').trim();
      if (!GAME_DISPLAY_NAMES[gameId] || seen.has(gameId)) continue;
      seen.add(gameId);
      const reason = stripHtml(rec.reason);
      if (!reason) continue;
      recommendedGames.push({
        gameId,
        gameName: GAME_DISPLAY_NAMES[gameId],
        reason
      });
      if (recommendedGames.length >= 3) break;
    }
  }

  return {
    insufficientData: Boolean(payload.insufficientData),
    weeklySummary: weeklySummary || explanation,
    strengths: sanitizeList(payload.strengths, 5),
    practiceOpportunities: sanitizeList(payload.practiceOpportunities, 5),
    recommendedGames,
    explanation: explanation || weeklySummary,
    confidenceOrDataLimitations:
      stripHtml(payload.confidenceOrDataLimitations) ||
      'Advisory reflections based strictly on recorded practice sessions.',
    suggestedQuestions: sanitizeList(payload.suggestedQuestions, 4)
  };
}

export function mapCoachCallableError(err) {
  if (err instanceof CoachClientError) return err;
  const rawCode = String(err?.code || '').replace(/^functions\//, '');

  switch (rawCode) {
    case 'unauthenticated':
      return new CoachClientError(
        'unauthenticated',
        'Please sign in with your Firebase account to use Luma AI Coach.'
      );
    case 'permission-denied':
      return new CoachClientError(
        'permission-denied',
        'Access denied: AI Coach only analyzes sessions belonging to the signed-in account.'
      );
    case 'resource-exhausted':
      return new CoachClientError(
        'resource-exhausted',
        err?.message || 'AI Coach limit reached temporarily. Please wait a minute and try again.'
      );
    case 'failed-precondition':
      return new CoachClientError(
        'failed-precondition',
        'Luma AI Coach server configuration is incomplete. Existing analytics remain available.'
      );
    case 'not-found':
      return new CoachClientError(
        'not-found',
        'Luma AI Coach backend is not deployed on this plan yet. Existing rule-based Practice Insights and analytics remain available.'
      );
    case 'deadline-exceeded':
    case 'unavailable':
      return new CoachClientError(
        'unavailable',
        'Could not reach Luma AI Coach right now. Check your connection and try again.'
      );
    default:
      return new CoachClientError(
        'internal',
        'Unable to generate AI Coach insights right now. Existing rule-based analytics remain available.'
      );
  }
}
