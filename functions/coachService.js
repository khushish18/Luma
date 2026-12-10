import {
  ALLOWED_GAME_IDS,
  validateAndNormalizeCoachResponse
} from './coachValidation.js';

export class CoachBackendError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function buildCoachSystemPrompt() {
  return [
    'You are Luma AI Coach, a warm, supportive, non-clinical practice coach for caregivers.',
    'You only analyze anonymized game practice telemetry provided in JSON.',
    'Strict rules:',
    '1. Never diagnose, detect, evaluate, or mention ADHD severity, mental disorders, intelligence, or clinical treatment.',
    '2. Never invent statistics, sessions, accuracy values, or dates not present in the telemetry.',
    '3. If the telemetry lacks enough data to answer a question, state clearly what is missing in confidenceOrDataLimitations and explanation.',
    '4. Never tell the caregiver you changed difficulty levels—adaptive levels are managed automatically and your suggestions are strictly advisory.',
    `5. For recommendedGames, choose only from these exact gameIds: ${ALLOWED_GAME_IDS.join(', ')}.`,
    '6. Output valid JSON only (no markdown, no HTML) matching this exact schema:',
    '{"weeklySummary": string, "strengths": string[], "practiceOpportunities": string[], "recommendedGames": [{"gameId": string, "reason": string}], "explanation": string, "confidenceOrDataLimitations": string, "suggestedQuestions": string[]}'
  ].join('\n');
}

export function buildCoachUserPrompt(anonymizedMetrics, question = '', mode = 'insights') {
  return JSON.stringify({
    mode,
    caregiverQuestion: mode === 'ask' ? question : null,
    anonymizedMetrics
  });
}

export async function requestOpenAICoach({
  apiKey,
  anonymizedMetrics,
  question = '',
  mode = 'insights',
  fetchFn = globalThis.fetch,
  model = 'gpt-4o-mini',
  timeoutMs = 15000
}) {
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
    throw new CoachBackendError(
      'failed-precondition',
      'AI Coach service is not configured on the server.'
    );
  }
  if (typeof fetchFn !== 'function') {
    throw new CoachBackendError('unavailable', 'Network client is unavailable.');
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  let response;
  try {
    response = await fetchFn('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 700,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: buildCoachSystemPrompt() },
          { role: 'user', content: buildCoachUserPrompt(anonymizedMetrics, question, mode) }
        ]
      }),
      signal: controller?.signal
    });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new CoachBackendError(
        'deadline-exceeded',
        'Luma AI Coach timed out while preparing insights. Please try again.'
      );
    }
    throw new CoachBackendError(
      'unavailable',
      'Could not reach the AI Coach provider right now. Existing analytics remain available.'
    );
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new CoachBackendError(
        'resource-exhausted',
        'AI Coach is temporarily busy. Please wait a minute and try again.'
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new CoachBackendError(
        'failed-precondition',
        'Server AI configuration could not be verified. Please contact the administrator.'
      );
    }
    throw new CoachBackendError(
      'unavailable',
      'The AI Coach provider returned an unexpected error. Please retry shortly.'
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new CoachBackendError(
      'internal',
      'Received an unreadable response from the AI Coach provider.'
    );
  }

  const rawContent = data?.choices?.[0]?.message?.content;
  try {
    return validateAndNormalizeCoachResponse(rawContent);
  } catch {
    throw new CoachBackendError(
      'internal',
      'Luma AI Coach received an incomplete response format. Please try again.'
    );
  }
}
