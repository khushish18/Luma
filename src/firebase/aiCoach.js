import { httpsCallable } from 'firebase/functions';
import { functions, isFirebaseConfigured } from './config';
import {
  CoachClientError,
  validateCoachUiResponse,
  mapCoachCallableError
} from '../engine/coachClient';

export async function requestAiCoach({
  mode = 'insights',
  question = '',
  dateRange = '7d',
  currentUser = null,
  callableFactory = httpsCallable
}) {
  if (!currentUser || !currentUser.uid) {
    throw new CoachClientError(
      'unauthenticated',
      'Please sign in before asking Luma AI Coach.'
    );
  }

  if (!isFirebaseConfigured || !functions || currentUser.isDemo) {
    throw new CoachClientError(
      'demo-mode',
      'Luma AI Coach is unavailable in Local Demo Mode. Connect Firebase Cloud Functions and a server-side OpenAI API key to enable AI-assisted caregiver reflections.'
    );
  }

  const trimmedQuestion = String(question || '').trim();
  if (mode === 'ask' && trimmedQuestion.length < 3) {
    throw new CoachClientError(
      'invalid-argument',
      'Please enter a short question (at least 3 characters).'
    );
  }

  try {
    const callable = callableFactory(functions, 'lumaAiCoach');
    // Never pass client UID or PII; backend derives UID from verified Firebase Auth context
    const result = await callable({
      mode: mode === 'ask' ? 'ask' : 'insights',
      question: mode === 'ask' ? trimmedQuestion : '',
      dateRange
    });
    return validateCoachUiResponse(result?.data);
  } catch (err) {
    throw mapCoachCallableError(err);
  }
}
