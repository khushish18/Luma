/**
 * Session Completion Persistence & Retry Recovery Helper (Phase 1B + Phase 2B Outbox Integration)
 * Ensures failed Firestore/storage writes never show a misleading saved state,
 * persists failed Firebase saves in the UID-scoped outbox across reloads/navigation,
 * and prevents duplicate writes or rewards.
 */

import { evaluateAdaptiveProgression } from './adaptiveEngine';
import { createSessionId } from './metrics';
import {
  enqueuePendingSession,
  getPendingSessions,
  updatePendingSession,
  removePendingSession
} from './sessionOutbox';

async function syncAdaptiveLevelSafely({ uid, gameId, adaptiveResult, sessionService }) {
  if (!adaptiveResult?.applied) {
    return { levelSyncStatus: 'skipped', levelSyncWarning: '', levelErrorCode: '' };
  }

  try {
    const levelRes = await sessionService.setUserGameLevel(uid, gameId, adaptiveResult.nextLevel);
    if (levelRes && levelRes.ok === false) {
      return {
        levelSyncStatus: 'failed',
        levelErrorCode: levelRes.code || 'level-sync-failed',
        levelSyncWarning:
          levelRes.message ||
          'Session saved, though your next difficulty level could not sync right now.'
      };
    }
    return { levelSyncStatus: 'synced', levelSyncWarning: '', levelErrorCode: '' };
  } catch (err) {
    return {
      levelSyncStatus: 'failed',
      levelErrorCode: err?.code || 'level-sync-failed',
      levelSyncWarning:
        err?.message ||
        'Session saved, though your next difficulty level could not sync right now.'
    };
  }
}

function safeOutboxEnqueue(uid, payload, metadata) {
  try {
    const res = enqueuePendingSession(uid, payload, metadata);
    if (!res?.ok) {
      return { outboxSaved: false, outboxWarning: res?.message || 'Could not queue session offline.', record: null };
    }
    return { outboxSaved: true, outboxWarning: '', record: res.record || null };
  } catch {
    return { outboxSaved: false, outboxWarning: 'Could not queue session offline.', record: null };
  }
}

function safeOutboxUpdate(uid, sessionId, updates) {
  try {
    return updatePendingSession(uid, sessionId, updates);
  } catch {
    return { ok: false, updated: false, message: 'Could not update offline queue record.' };
  }
}

function safeOutboxRemove(uid, sessionId) {
  try {
    return removePendingSession(uid, sessionId);
  } catch {
    return { ok: false, removed: false, message: 'Could not remove offline queue record.' };
  }
}

function isMatchingAuthenticatedUid({ uid, authenticatedUid, entryUid, payload }) {
  if (!uid || !authenticatedUid || uid !== authenticatedUid) return false;
  if (entryUid && entryUid !== uid) return false;
  if (payload?.uid && payload.uid !== uid) return false;
  if (payload?.userId && payload.userId !== uid) return false;
  return true;
}

/**
 * Safely load pending outbox entries strictly scoped to the currently authenticated UID.
 */
export function loadAuthenticatedOutbox({
  uid,
  authenticatedUid = uid,
  enableOutbox = false
}) {
  if (!enableOutbox || !uid || !authenticatedUid || uid !== authenticatedUid) {
    return { ok: true, sessions: [], outboxError: '' };
  }

  try {
    const res = getPendingSessions(uid);
    if (!res?.ok) {
      return { ok: false, sessions: [], outboxError: res?.message || '' };
    }
    const verified = (res.sessions || []).filter((entry) =>
      isMatchingAuthenticatedUid({
        uid,
        authenticatedUid,
        entryUid: entry?.uid,
        payload: entry?.payload
      })
    );
    return { ok: true, sessions: verified, outboxError: '' };
  } catch {
    return { ok: false, sessions: [], outboxError: 'Unable to read pending offline sessions.' };
  }
}

export async function saveCompletedSessionFlow({
  uid,
  authenticatedUid = uid,
  enableOutbox = false,
  rawMetrics,
  gameTitle = '',
  currentLevel = 1,
  cachedSessions = [],
  syncedSessionIds = new Set(),
  sessionService
}) {
  if (!rawMetrics || rawMetrics.completionStatus === 'incomplete') {
    return null;
  }

  if (!uid || (enableOutbox && authenticatedUid !== uid)) {
    return {
      saveStatus: 'failed',
      alreadySynced: false,
      sessionSynced: false,
      savedSession: null,
      pendingUid: null,
      pendingPayload: null,
      adaptiveResult: evaluateAdaptiveProgression(currentLevel, rawMetrics, []),
      priorSessions: [],
      levelSyncStatus: 'skipped',
      levelSyncWarning: '',
      outboxSaved: false,
      outboxWarning: '',
      saveError: 'Account verification required before saving this session.'
    };
  }

  const sessionId = rawMetrics.sessionId || createSessionId();
  let priorSessions = [];

  try {
    // Adaptive progression (SMA-5) only requires the latest completed runs for this gameId
    priorSessions = await sessionService.getUserSessions(uid, rawMetrics.gameId, {
      maxSessions: 10
    });
  } catch {
    priorSessions = (cachedSessions || []).filter(
      (s) => s && s.gameId === rawMetrics.gameId && s.completionStatus !== 'incomplete'
    );
  }

  const normalizedMetrics = { ...rawMetrics, sessionId, userId: uid, uid };
  const adaptiveResult = evaluateAdaptiveProgression(currentLevel, normalizedMetrics, priorSessions);

  const pendingPayload = {
    ...normalizedMetrics,
    gameTitle: gameTitle || rawMetrics.gameTitle || rawMetrics.gameId,
    nextRecommendedLevel: adaptiveResult.nextLevel
  };

  if (syncedSessionIds.has(sessionId)) {
    return {
      saveStatus: 'saved',
      alreadySynced: true,
      sessionSynced: true,
      savedSession: pendingPayload,
      pendingUid: uid,
      pendingPayload: null,
      adaptiveResult,
      priorSessions,
      levelSyncStatus: 'synced',
      levelSyncWarning: '',
      outboxSaved: false,
      outboxWarning: '',
      saveError: ''
    };
  }

  try {
    const saved = await sessionService.saveSession(uid, pendingPayload);
    if (!saved) {
      throw new Error('Could not save this session to storage. Please tap Retry Save.');
    }

    // Record session synced before attempting adaptive level write so level-sync errors never trigger duplicate session saves
    syncedSessionIds.add(sessionId);

    const { levelSyncStatus, levelSyncWarning, levelErrorCode } = await syncAdaptiveLevelSafely({
      uid,
      gameId: rawMetrics.gameId,
      adaptiveResult,
      sessionService
    });

    let outboxSaved = false;
    let outboxWarning = '';
    if (enableOutbox) {
      if (levelSyncStatus === 'failed') {
        const qRes = safeOutboxEnqueue(uid, saved || pendingPayload, {
          uid,
          status: 'pending',
          sessionSynced: true,
          levelSynced: false,
          adaptiveApplied: Boolean(adaptiveResult.applied),
          targetLevel: adaptiveResult.nextLevel,
          attempts: 1,
          lastAttemptAt: new Date().toISOString(),
          lastErrorCode: levelErrorCode || 'level-sync-failed',
          lastErrorMessage: levelSyncWarning
        });
        outboxSaved = qRes.outboxSaved;
        outboxWarning = qRes.outboxWarning;
      } else {
        safeOutboxRemove(uid, sessionId);
      }
    }

    return {
      saveStatus: 'saved',
      alreadySynced: false,
      sessionSynced: true,
      savedSession: saved,
      pendingUid: uid,
      pendingPayload: null,
      adaptiveResult,
      priorSessions,
      levelSyncStatus,
      levelSyncWarning,
      outboxSaved,
      outboxWarning,
      saveError: ''
    };
  } catch (err) {
    const saveError =
      err?.message ||
      'Could not save this session right now. Check your connection and tap Retry Save.';
    let outboxSaved = false;
    let outboxWarning = '';

    if (enableOutbox) {
      const qRes = safeOutboxEnqueue(uid, pendingPayload, {
        uid,
        status: 'pending',
        sessionSynced: false,
        levelSynced: false,
        adaptiveApplied: Boolean(adaptiveResult.applied),
        targetLevel: adaptiveResult.nextLevel,
        attempts: 1,
        lastAttemptAt: new Date().toISOString(),
        lastErrorCode: err?.code || 'firestore/write-error',
        lastErrorMessage: saveError
      });
      outboxSaved = qRes.outboxSaved;
      outboxWarning = qRes.outboxWarning;
    }

    return {
      saveStatus: 'failed',
      alreadySynced: false,
      sessionSynced: false,
      savedSession: null,
      pendingUid: uid,
      pendingPayload,
      adaptiveResult,
      priorSessions,
      levelSyncStatus: 'skipped',
      levelSyncWarning: '',
      outboxSaved,
      outboxWarning,
      saveError
    };
  }
}

export async function retryCompletedSessionSave({
  uid,
  authenticatedUid = uid,
  getAuthenticatedUid = null,
  enableOutbox = false,
  pendingUid = null,
  pendingPayload,
  adaptiveResult = null,
  sessionSyncedAlready = false,
  priorAttempts = 0,
  syncedSessionIds = new Set(),
  sessionService
}) {
  if (!pendingPayload) {
    return {
      saveStatus: 'failed',
      uidMismatch: false,
      alreadySynced: false,
      sessionSynced: false,
      savedSession: null,
      pendingPayload: null,
      levelSyncStatus: 'skipped',
      levelSyncWarning: '',
      errorCode: 'outbox/invalid-payload',
      outboxWarning: '',
      saveError: 'No pending session data is available to retry.'
    };
  }

  const liveAuthUid = typeof getAuthenticatedUid === 'function' ? getAuthenticatedUid() : authenticatedUid;
  const targetUid = pendingUid || pendingPayload.userId || pendingPayload.uid || null;
  if (
    !isMatchingAuthenticatedUid({
      uid,
      authenticatedUid: liveAuthUid,
      entryUid: targetUid,
      payload: pendingPayload
    })
  ) {
    return {
      saveStatus: 'failed',
      uidMismatch: true,
      alreadySynced: false,
      sessionSynced: false,
      savedSession: null,
      pendingPayload: null,
      levelSyncStatus: 'skipped',
      levelSyncWarning: '',
      errorCode: 'outbox/uid-mismatch',
      outboxWarning: '',
      saveError: 'Active account changed. Previous session data was cleared to protect account isolation.'
    };
  }

  const sessionId = pendingPayload.sessionId;
  const alreadySavedSession = Boolean(
    sessionSyncedAlready || (sessionId && syncedSessionIds.has(sessionId))
  );

  // If session was already synced previously and no adaptive level update remains, clean up queue without re-saving
  if (alreadySavedSession && !adaptiveResult?.applied) {
    if (enableOutbox && sessionId) {
      safeOutboxRemove(uid, sessionId);
    }
    return {
      saveStatus: 'saved',
      uidMismatch: false,
      alreadySynced: true,
      sessionSynced: true,
      savedSession: pendingPayload,
      pendingPayload: null,
      levelSyncStatus: 'synced',
      levelSyncWarning: '',
      errorCode: '',
      outboxWarning: '',
      saveError: ''
    };
  }

  let savedSession = pendingPayload;
  if (!alreadySavedSession) {
    try {
      const saved = await sessionService.saveSession(uid, pendingPayload);
      if (!saved) {
        throw new Error('Could not save this session to storage. Please tap Retry Save.');
      }
      savedSession = saved;
      if (sessionId) {
        syncedSessionIds.add(sessionId);
      }
    } catch (err) {
      const errorCode = err?.code || 'firestore/write-error';
      const saveError =
        err?.message ||
        'This session still has not synced yet. Please check your connection and tap Retry Save.';
      let outboxWarning = '';
      if (enableOutbox && sessionId) {
        const upd = safeOutboxUpdate(uid, sessionId, {
          sessionSynced: false,
          attempts: Math.max(0, Number(priorAttempts) || 0) + 1,
          lastAttemptAt: new Date().toISOString(),
          lastErrorCode: errorCode,
          lastErrorMessage: saveError
        });
        if (!upd?.ok && upd?.message) outboxWarning = upd.message;
      }
      return {
        saveStatus: 'failed',
        uidMismatch: false,
        alreadySynced: false,
        sessionSynced: false,
        savedSession: null,
        pendingPayload,
        levelSyncStatus: 'skipped',
        levelSyncWarning: '',
        errorCode,
        outboxWarning,
        saveError
      };
    }
  }

  // Record session synced in outbox immediately so a mid-sync account switch won't leave this session marked unsynced
  if (enableOutbox && sessionId && !alreadySavedSession) {
    if (!adaptiveResult?.applied) {
      safeOutboxRemove(uid, sessionId);
    } else {
      safeOutboxUpdate(uid, sessionId, {
        sessionSynced: true,
        levelSynced: false
      });
    }
  }

  // Re-verify live authenticated UID before issuing adaptive level write
  const postSessionAuthUid =
    typeof getAuthenticatedUid === 'function' ? getAuthenticatedUid() : authenticatedUid;
  if (
    !isMatchingAuthenticatedUid({
      uid,
      authenticatedUid: postSessionAuthUid,
      entryUid: targetUid,
      payload: pendingPayload
    })
  ) {
    return {
      saveStatus: 'failed',
      uidMismatch: true,
      alreadySynced: alreadySavedSession,
      sessionSynced: true,
      savedSession: null,
      pendingPayload: null,
      levelSyncStatus: 'skipped',
      levelSyncWarning: '',
      errorCode: 'outbox/uid-mismatch',
      outboxWarning: '',
      saveError: 'Active account changed. Remaining sync stopped to protect account isolation.'
    };
  }

  const { levelSyncStatus, levelSyncWarning, levelErrorCode } = await syncAdaptiveLevelSafely({
    uid,
    gameId: pendingPayload.gameId,
    adaptiveResult,
    sessionService
  });

  let outboxWarning = '';
  if (enableOutbox && sessionId) {
    if (levelSyncStatus === 'failed') {
      const upd = safeOutboxUpdate(uid, sessionId, {
        sessionSynced: true,
        levelSynced: false,
        attempts: Math.max(0, Number(priorAttempts) || 0) + 1,
        lastAttemptAt: new Date().toISOString(),
        lastErrorCode: levelErrorCode || 'level-sync-failed',
        lastErrorMessage: levelSyncWarning
      });
      if (!upd?.ok && upd?.message) outboxWarning = upd.message;
    } else {
      const rem = safeOutboxRemove(uid, sessionId);
      if (!rem?.ok && rem?.message) outboxWarning = rem.message;
    }
  }

  return {
    saveStatus: 'saved',
    uidMismatch: false,
    alreadySynced: alreadySavedSession,
    sessionSynced: true,
    savedSession,
    pendingPayload: null,
    levelSyncStatus,
    levelSyncWarning,
    errorCode: levelSyncStatus === 'failed' ? levelErrorCode || 'level-sync-failed' : '',
    outboxWarning,
    saveError: ''
  };
}

/**
 * Retry a queued record retrieved from `sessionOutbox` on manual or auto sync action.
 */
export async function retryQueuedOutboxEntry({
  uid,
  authenticatedUid,
  getAuthenticatedUid = null,
  entry,
  syncedSessionIds = new Set(),
  sessionService
}) {
  if (!entry || !entry.payload) {
    return {
      saveStatus: 'failed',
      uidMismatch: false,
      sessionSynced: false,
      levelSyncStatus: 'skipped',
      errorCode: 'outbox/invalid-payload',
      saveError: 'Invalid pending session record.'
    };
  }

  const adaptiveResult = entry.adaptiveApplied && !entry.levelSynced
    ? { applied: true, nextLevel: entry.targetLevel, change: 'maintained' }
    : { applied: false, nextLevel: entry.targetLevel, change: 'maintained' };

  return retryCompletedSessionSave({
    uid,
    authenticatedUid,
    getAuthenticatedUid,
    enableOutbox: true,
    pendingUid: entry.uid,
    pendingPayload: entry.payload,
    adaptiveResult,
    sessionSyncedAlready: Boolean(entry.sessionSynced),
    priorAttempts: entry.attempts || 0,
    syncedSessionIds,
    sessionService
  });
}

