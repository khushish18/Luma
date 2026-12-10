import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { handleCoachRequest } from './coachHandler.js';
import { FirestoreRateLimiter } from './coachRateLimiter.js';

if (getApps().length === 0) {
  initializeApp();
}

const adminDb = getFirestore();
const openAiApiKey = defineSecret('OPENAI_API_KEY');
const sharedRateLimiter = new FirestoreRateLimiter(adminDb, {
  maxRequests: 15,
  windowMs: 10 * 60 * 1000
});

async function fetchUserSessionsAndLevels(verifiedUid) {
  const sessionsSnap = await adminDb
    .collection('users')
    .doc(verifiedUid)
    .collection('sessions')
    .orderBy('timestamp', 'desc')
    .limit(100)
    .get();

  const sessions = [];
  sessionsSnap.forEach((docSnap) => {
    const item = docSnap.data();
    if (item && item.completionStatus !== 'incomplete') {
      sessions.push(item);
    }
  });

  const levelsSnap = await adminDb
    .collection('users')
    .doc(verifiedUid)
    .collection('progress')
    .get();

  const levelsMap = {};
  levelsSnap.forEach((docSnap) => {
    const item = docSnap.data();
    if (item && Number.isFinite(Number(item.level))) {
      levelsMap[docSnap.id] = Number(item.level);
    }
  });

  return { sessions, levelsMap };
}

export const lumaAiCoach = onCall(
  {
    region: 'us-central1',
    secrets: [openAiApiKey],
    cors: true,
    timeoutSeconds: 30,
    memory: '256MiB',
    maxInstances: 10
  },
  async (request) => {
    try {
      return await handleCoachRequest(
        {
          auth: request.auth,
          data: request.data
        },
        {
          fetchUserSessionsAndLevels,
          apiKey: openAiApiKey.value(),
          rateLimiter: sharedRateLimiter
        }
      );
    } catch (err) {
      const validCodes = new Set([
        'unauthenticated',
        'permission-denied',
        'invalid-argument',
        'resource-exhausted',
        'failed-precondition',
        'deadline-exceeded',
        'unavailable',
        'internal'
      ]);
      const code = validCodes.has(err?.code) ? err.code : 'internal';
      const message =
        err?.message || 'Unable to process AI Coach request right now. Please try again.';
      throw new HttpsError(code, message);
    }
  }
);
