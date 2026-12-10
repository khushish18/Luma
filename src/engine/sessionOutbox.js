/**
 * UID-Scoped Persistent Session Outbox Storage Service (Phase 2A)
 * Pure JavaScript localStorage queue independent of React and Firebase.
 * Stores strictly sanitized completed session telemetry per authenticated UID.
 */

import {
  GAME_DISPLAY_NAMES,
  NON_REACTION_TIME_GAMES,
  pickRelevantGameMetrics
} from './metrics';

export const OUTBOX_SCHEMA_VERSION = 1;
export const OUTBOX_KEY_PREFIX = 'luma_outbox_v1_';
export const MAX_PENDING_SESSIONS = 30;

const ALLOWED_STATUSES = new Set(['pending', 'syncing', 'failed_permanent']);

function isValidUid(uid) {
  return (
    typeof uid === 'string' &&
    uid.trim().length > 0 &&
    uid.trim() === uid &&
    !/\s/.test(uid)
  );
}

function isDemoUid(uid) {
  return typeof uid === 'string' && (uid.startsWith('guest_') || uid.startsWith('demo_user_'));
}

export function getOutboxStorageKey(uid) {
  if (!isValidUid(uid)) return null;
  return `${OUTBOX_KEY_PREFIX}${uid}`;
}

function resolveLocalStorage() {
  try {
    const ls = typeof globalThis !== 'undefined' ? globalThis.localStorage : null;
    if (
      !ls ||
      typeof ls.getItem !== 'function' ||
      typeof ls.setItem !== 'function' ||
      typeof ls.removeItem !== 'function'
    ) {
      return null;
    }
    return ls;
  } catch {
    return null;
  }
}

function classifyWriteError(err) {
  const name = err?.name || '';
  const code = err?.code;
  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014
  ) {
    return {
      code: 'outbox/quota-exceeded',
      message: 'Browser storage is full. Sync or clear older saved items before queuing more sessions.'
    };
  }
  if (err instanceof TypeError) {
    return {
      code: 'outbox/serialization-error',
      message: 'Could not serialize session data for offline storage.'
    };
  }
  return {
    code: 'outbox/write-failed',
    message: 'Could not write pending session to browser storage.'
  };
}

/**
 * Strip any non-telemetry / PII / credential fields (passwords, tokens, emails, displayNames, API keys).
 */
function sanitizeOutboxPayload(rawPayload, uid) {
  if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
    return { valid: false, code: 'outbox/invalid-payload', message: 'Session payload must be an object.' };
  }

  const sessionId = typeof rawPayload.sessionId === 'string' ? rawPayload.sessionId.trim() : '';
  if (!sessionId) {
    return { valid: false, code: 'outbox/missing-session-id', message: 'Session payload requires a valid sessionId.' };
  }

  const gameId = typeof rawPayload.gameId === 'string' ? rawPayload.gameId.trim() : '';
  if (!gameId) {
    return { valid: false, code: 'outbox/missing-game-id', message: 'Session payload requires a valid gameId.' };
  }

  if (rawPayload.completionStatus !== 'completed') {
    return {
      valid: false,
      code: 'outbox/incomplete-session',
      message: 'Only completed sessions can be stored in the offline outbox.'
    };
  }

  if (
    (rawPayload.uid !== undefined && rawPayload.uid !== null && rawPayload.uid !== uid) ||
    (rawPayload.userId !== undefined && rawPayload.userId !== null && rawPayload.userId !== uid)
  ) {
    return {
      valid: false,
      code: 'outbox/uid-mismatch',
      message: 'Session payload UID does not match the requested account UID.'
    };
  }

  const rawAccuracy = Number(rawPayload.accuracy);
  const accuracy = Number.isFinite(rawAccuracy)
    ? Math.max(0, Math.min(100, Number(rawAccuracy.toFixed(1))))
    : 0;

  const rawLevel = Number(rawPayload.difficultyLevel ?? rawPayload.level ?? 1);
  const difficultyLevel = Number.isFinite(rawLevel)
    ? Math.max(1, Math.min(5, Math.round(rawLevel)))
    : 1;

  const rawNextLevel = Number(rawPayload.nextRecommendedLevel ?? difficultyLevel);
  const nextRecommendedLevel = Number.isFinite(rawNextLevel)
    ? Math.max(1, Math.min(5, Math.round(rawNextLevel)))
    : difficultyLevel;

  const correctResponses = Math.max(
    0,
    Number(rawPayload.correctResponses ?? rawPayload.correct ?? 0) || 0
  );
  const incorrectResponses = Math.max(
    0,
    Number(rawPayload.incorrectResponses ?? rawPayload.incorrect ?? 0) || 0
  );

  const rawScore = Number(rawPayload.score);
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.round(rawScore)) : 0;

  const rawDuration = rawPayload.duration ?? rawPayload.durationSeconds;
  const duration =
    rawDuration !== undefined && rawDuration !== null && Number.isFinite(Number(rawDuration))
      ? Math.max(1, Math.round(Number(rawDuration)))
      : 1;

  const rawRt = rawPayload.averageReactionTime ?? rawPayload.avgReactionTimeMs;
  const averageReactionTime =
    !NON_REACTION_TIME_GAMES.has(gameId) &&
    rawRt !== null &&
    rawRt !== undefined &&
    Number.isFinite(Number(rawRt)) &&
    Number(rawRt) > 0
      ? Math.round(Number(rawRt))
      : null;

  const completedAt =
    typeof rawPayload.completedAt === 'string' && rawPayload.completedAt.trim()
      ? rawPayload.completedAt
      : typeof rawPayload.timestamp === 'string' && rawPayload.timestamp.trim()
      ? rawPayload.timestamp
      : new Date().toISOString();

  const startedAt =
    typeof rawPayload.startedAt === 'string' && rawPayload.startedAt.trim()
      ? rawPayload.startedAt
      : completedAt;

  const gameName =
    typeof rawPayload.gameName === 'string' && rawPayload.gameName.trim()
      ? rawPayload.gameName.trim()
      : GAME_DISPLAY_NAMES[gameId] || gameId;

  const gameTitle =
    typeof rawPayload.gameTitle === 'string' && rawPayload.gameTitle.trim()
      ? rawPayload.gameTitle.trim()
      : gameName;

  const specificSource =
    rawPayload.gameSpecificMetrics && typeof rawPayload.gameSpecificMetrics === 'object'
      ? rawPayload.gameSpecificMetrics
      : {};
  const gameSpecificMetrics = pickRelevantGameMetrics(gameId, specificSource);

  return {
    valid: true,
    payload: {
      sessionId,
      userId: uid,
      uid,
      gameId,
      gameName,
      gameTitle,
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
      nextRecommendedLevel,
      startedAt,
      completedAt,
      timestamp: completedAt,
      completionStatus: 'completed',
      gameSpecificMetrics
    }
  };
}

function getCompletionSortMs(record) {
  const ts = record?.payload?.completedAt || record?.payload?.timestamp || record?.enqueuedAt;
  const parsed = new Date(ts || 0).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function sortRecordsFifo(records) {
  return [...records].sort((a, b) => {
    const diff = getCompletionSortMs(a) - getCompletionSortMs(b);
    if (diff !== 0) return diff;
    const enqA = new Date(a?.enqueuedAt || 0).getTime();
    const enqB = new Date(b?.enqueuedAt || 0).getTime();
    return (Number.isFinite(enqA) ? enqA : 0) - (Number.isFinite(enqB) ? enqB : 0);
  });
}

function validateStoredRecord(record, expectedUid) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null;
  if (record.schemaVersion !== OUTBOX_SCHEMA_VERSION) return null;
  if (record.uid !== expectedUid) return null;

  const check = sanitizeOutboxPayload(record.payload, expectedUid);
  if (!check.valid || check.payload.sessionId !== record.sessionId) return null;

  const targetLevelNum = Number(record.targetLevel ?? check.payload.nextRecommendedLevel);
  const targetLevel = Number.isFinite(targetLevelNum)
    ? Math.max(1, Math.min(5, Math.round(targetLevelNum)))
    : check.payload.nextRecommendedLevel;

  return {
    schemaVersion: OUTBOX_SCHEMA_VERSION,
    uid: expectedUid,
    sessionId: check.payload.sessionId,
    status: ALLOWED_STATUSES.has(record.status) ? record.status : 'pending',
    sessionSynced: Boolean(record.sessionSynced),
    levelSynced: Boolean(record.levelSynced),
    targetLevel,
    adaptiveApplied: Boolean(record.adaptiveApplied),
    attempts: Math.max(0, Math.round(Number(record.attempts) || 0)),
    lastAttemptAt: typeof record.lastAttemptAt === 'string' ? record.lastAttemptAt : null,
    nextRetryAt:
      record.nextRetryAt !== null &&
      record.nextRetryAt !== undefined &&
      Number.isFinite(Number(record.nextRetryAt))
        ? Number(record.nextRetryAt)
        : null,
    leaseUntil:
      record.leaseUntil !== null &&
      record.leaseUntil !== undefined &&
      Number.isFinite(Number(record.leaseUntil))
        ? Number(record.leaseUntil)
        : null,
    lastErrorCode: typeof record.lastErrorCode === 'string' ? record.lastErrorCode : null,
    lastErrorMessage: typeof record.lastErrorMessage === 'string' ? record.lastErrorMessage : null,
    enqueuedAt:
      typeof record.enqueuedAt === 'string' && record.enqueuedAt.trim()
        ? record.enqueuedAt
        : check.payload.completedAt,
    payload: check.payload
  };
}

function readQueueInternal(ls, uid) {
  const key = getOutboxStorageKey(uid);
  let raw = null;
  try {
    raw = ls.getItem(key);
  } catch {
    return {
      ok: false,
      code: 'outbox/read-failed',
      message: 'Could not read pending sessions from browser storage.',
      sessions: [],
      recoveredFromCorruption: false,
      droppedCount: 0
    };
  }

  if (!raw) {
    return {
      ok: true,
      sessions: [],
      recoveredFromCorruption: false,
      droppedCount: 0
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: true,
      sessions: [],
      recoveredFromCorruption: true,
      droppedCount: 1
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      ok: true,
      sessions: [],
      recoveredFromCorruption: true,
      droppedCount: 1
    };
  }

  const valid = [];
  const seenIds = new Set();
  let droppedCount = 0;

  for (const item of parsed) {
    const clean = validateStoredRecord(item, uid);
    if (!clean || seenIds.has(clean.sessionId)) {
      droppedCount += 1;
      continue;
    }
    seenIds.add(clean.sessionId);
    valid.push(clean);
  }

  return {
    ok: true,
    sessions: sortRecordsFifo(valid),
    recoveredFromCorruption: droppedCount > 0,
    droppedCount
  };
}

function writeQueueInternal(ls, uid, records) {
  const key = getOutboxStorageKey(uid);
  let serialized;
  try {
    serialized = JSON.stringify(sortRecordsFifo(records));
  } catch (err) {
    return { ok: false, ...classifyWriteError(err) };
  }

  try {
    ls.setItem(key, serialized);
    return { ok: true };
  } catch (err) {
    return { ok: false, ...classifyWriteError(err) };
  }
}

function validateUidGate(uid) {
  if (!isValidUid(uid)) {
    return { ok: false, code: 'outbox/invalid-uid', message: 'A valid user UID is required.' };
  }
  if (isDemoUid(uid)) {
    return {
      ok: false,
      code: 'outbox/demo-user',
      message: 'Local demo accounts do not use the cloud sync outbox.'
    };
  }
  return { ok: true };
}

/**
 * Enqueue a completed session into `luma_outbox_v1_<uid>` or update an existing sessionId entry.
 */
export function enqueuePendingSession(uid, payload, metadata = {}) {
  const uidCheck = validateUidGate(uid);
  if (!uidCheck.ok) return uidCheck;

  if (
    metadata &&
    typeof metadata === 'object' &&
    metadata.uid !== undefined &&
    metadata.uid !== null &&
    metadata.uid !== uid
  ) {
    return {
      ok: false,
      code: 'outbox/uid-mismatch',
      message: 'Metadata UID does not match the target outbox UID.'
    };
  }

  const ls = resolveLocalStorage();
  if (!ls) {
    return {
      ok: false,
      code: 'outbox/storage-unavailable',
      message: 'Browser localStorage is unavailable.'
    };
  }

  const sanitized = sanitizeOutboxPayload(payload, uid);
  if (!sanitized.valid) {
    return { ok: false, code: sanitized.code, message: sanitized.message };
  }

  const readRes = readQueueInternal(ls, uid);
  if (!readRes.ok) {
    return { ok: false, code: readRes.code, message: readRes.message };
  }

  const safeMeta = metadata && typeof metadata === 'object' ? metadata : {};
  const existingIdx = readRes.sessions.findIndex((r) => r.sessionId === sanitized.payload.sessionId);

  if (existingIdx === -1 && readRes.sessions.length >= MAX_PENDING_SESSIONS) {
    return {
      ok: false,
      code: 'outbox/queue-full',
      count: readRes.sessions.length,
      maxSize: MAX_PENDING_SESSIONS,
      message: `Offline queue limit (${MAX_PENDING_SESSIONS}) reached. Existing pending sessions were preserved.`
    };
  }

  const nowIso = new Date().toISOString();
  const prev = existingIdx >= 0 ? readRes.sessions[existingIdx] : null;
  const targetLevelNum = Number(
    safeMeta.targetLevel ?? prev?.targetLevel ?? sanitized.payload.nextRecommendedLevel
  );
  const targetLevel = Number.isFinite(targetLevelNum)
    ? Math.max(1, Math.min(5, Math.round(targetLevelNum)))
    : sanitized.payload.nextRecommendedLevel;

  const nextRecord = {
    schemaVersion: OUTBOX_SCHEMA_VERSION,
    uid,
    sessionId: sanitized.payload.sessionId,
    status: ALLOWED_STATUSES.has(safeMeta.status)
      ? safeMeta.status
      : prev?.status || 'pending',
    sessionSynced:
      typeof safeMeta.sessionSynced === 'boolean'
        ? safeMeta.sessionSynced
        : Boolean(prev?.sessionSynced),
    levelSynced:
      typeof safeMeta.levelSynced === 'boolean'
        ? safeMeta.levelSynced
        : Boolean(prev?.levelSynced),
    targetLevel,
    adaptiveApplied:
      typeof safeMeta.adaptiveApplied === 'boolean'
        ? safeMeta.adaptiveApplied
        : Boolean(prev?.adaptiveApplied),
    attempts:
      Number.isFinite(Number(safeMeta.attempts))
        ? Math.max(0, Math.round(Number(safeMeta.attempts)))
        : prev?.attempts || 0,
    lastAttemptAt:
      typeof safeMeta.lastAttemptAt === 'string'
        ? safeMeta.lastAttemptAt
        : prev?.lastAttemptAt || null,
    nextRetryAt:
      safeMeta.nextRetryAt !== undefined
        ? safeMeta.nextRetryAt !== null && Number.isFinite(Number(safeMeta.nextRetryAt))
          ? Number(safeMeta.nextRetryAt)
          : null
        : prev?.nextRetryAt ?? null,
    leaseUntil:
      safeMeta.leaseUntil !== undefined
        ? safeMeta.leaseUntil !== null && Number.isFinite(Number(safeMeta.leaseUntil))
          ? Number(safeMeta.leaseUntil)
          : null
        : prev?.leaseUntil ?? null,
    lastErrorCode:
      typeof safeMeta.lastErrorCode === 'string'
        ? safeMeta.lastErrorCode
        : prev?.lastErrorCode || null,
    lastErrorMessage:
      typeof safeMeta.lastErrorMessage === 'string'
        ? safeMeta.lastErrorMessage
        : prev?.lastErrorMessage || null,
    enqueuedAt: prev?.enqueuedAt || nowIso,
    payload: sanitized.payload
  };

  const nextQueue = [...readRes.sessions];
  if (existingIdx >= 0) {
    nextQueue[existingIdx] = nextRecord;
  } else {
    nextQueue.push(nextRecord);
  }

  const writeRes = writeQueueInternal(ls, uid, nextQueue);
  if (!writeRes.ok) {
    return writeRes;
  }

  return {
    ok: true,
    action: existingIdx >= 0 ? 'updated' : 'enqueued',
    record: nextRecord,
    count: nextQueue.length
  };
}

/**
 * Retrieve all valid FIFO-ordered pending sessions strictly scoped to `uid`.
 */
export function getPendingSessions(uid) {
  const uidCheck = validateUidGate(uid);
  if (!uidCheck.ok) {
    return { ...uidCheck, uid: uid || null, sessions: [] };
  }

  const ls = resolveLocalStorage();
  if (!ls) {
    return {
      ok: false,
      uid,
      code: 'outbox/storage-unavailable',
      message: 'Browser localStorage is unavailable.',
      sessions: []
    };
  }

  const readRes = readQueueInternal(ls, uid);
  return {
    ok: readRes.ok,
    uid,
    sessions: readRes.sessions,
    recoveredFromCorruption: readRes.recoveredFromCorruption,
    droppedCount: readRes.droppedCount,
    ...(readRes.code ? { code: readRes.code, message: readRes.message } : {})
  };
}

/**
 * Update sync state / metadata for a single pending session without touching other queued records.
 */
export function updatePendingSession(uid, sessionId, updates = {}) {
  const uidCheck = validateUidGate(uid);
  if (!uidCheck.ok) return uidCheck;

  const cleanSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!cleanSessionId) {
    return { ok: false, code: 'outbox/missing-session-id', message: 'Valid sessionId is required.' };
  }

  if (
    updates &&
    typeof updates === 'object' &&
    updates.uid !== undefined &&
    updates.uid !== null &&
    updates.uid !== uid
  ) {
    return {
      ok: false,
      code: 'outbox/uid-mismatch',
      message: 'Cannot reassign a pending session to a different UID.'
    };
  }

  const ls = resolveLocalStorage();
  if (!ls) {
    return {
      ok: false,
      code: 'outbox/storage-unavailable',
      message: 'Browser localStorage is unavailable.'
    };
  }

  const readRes = readQueueInternal(ls, uid);
  if (!readRes.ok) {
    return { ok: false, code: readRes.code, message: readRes.message };
  }

  const idx = readRes.sessions.findIndex((r) => r.sessionId === cleanSessionId);
  if (idx === -1) {
    return {
      ok: false,
      updated: false,
      code: 'outbox/not-found',
      message: 'Pending session was not found in this user outbox.'
    };
  }

  const curr = readRes.sessions[idx];
  const safeUpdates = updates && typeof updates === 'object' ? updates : {};

  let nextPayload = curr.payload;
  if (safeUpdates.payload !== undefined) {
    const payloadCheck = sanitizeOutboxPayload(safeUpdates.payload, uid);
    if (!payloadCheck.valid || payloadCheck.payload.sessionId !== cleanSessionId) {
      return {
        ok: false,
        updated: false,
        code: payloadCheck.code || 'outbox/session-id-mismatch',
        message: payloadCheck.message || 'Updated payload must preserve UID and sessionId.'
      };
    }
    nextPayload = payloadCheck.payload;
  }

  const nextLevel = Number(safeUpdates.targetLevel ?? curr.targetLevel);
  const nextRecord = {
    ...curr,
    status: ALLOWED_STATUSES.has(safeUpdates.status) ? safeUpdates.status : curr.status,
    sessionSynced:
      typeof safeUpdates.sessionSynced === 'boolean'
        ? safeUpdates.sessionSynced
        : curr.sessionSynced,
    levelSynced:
      typeof safeUpdates.levelSynced === 'boolean' ? safeUpdates.levelSynced : curr.levelSynced,
    targetLevel: Number.isFinite(nextLevel)
      ? Math.max(1, Math.min(5, Math.round(nextLevel)))
      : curr.targetLevel,
    adaptiveApplied:
      typeof safeUpdates.adaptiveApplied === 'boolean'
        ? safeUpdates.adaptiveApplied
        : curr.adaptiveApplied,
    attempts:
      Number.isFinite(Number(safeUpdates.attempts))
        ? Math.max(0, Math.round(Number(safeUpdates.attempts)))
        : curr.attempts,
    lastAttemptAt:
      safeUpdates.lastAttemptAt !== undefined
        ? typeof safeUpdates.lastAttemptAt === 'string'
          ? safeUpdates.lastAttemptAt
          : null
        : curr.lastAttemptAt,
    nextRetryAt:
      safeUpdates.nextRetryAt !== undefined
        ? safeUpdates.nextRetryAt !== null && Number.isFinite(Number(safeUpdates.nextRetryAt))
          ? Number(safeUpdates.nextRetryAt)
          : null
        : curr.nextRetryAt,
    leaseUntil:
      safeUpdates.leaseUntil !== undefined
        ? safeUpdates.leaseUntil !== null && Number.isFinite(Number(safeUpdates.leaseUntil))
          ? Number(safeUpdates.leaseUntil)
          : null
        : curr.leaseUntil,
    lastErrorCode:
      safeUpdates.lastErrorCode !== undefined
        ? typeof safeUpdates.lastErrorCode === 'string'
          ? safeUpdates.lastErrorCode
          : null
        : curr.lastErrorCode,
    lastErrorMessage:
      safeUpdates.lastErrorMessage !== undefined
        ? typeof safeUpdates.lastErrorMessage === 'string'
          ? safeUpdates.lastErrorMessage
          : null
        : curr.lastErrorMessage,
    payload: nextPayload
  };

  const nextQueue = [...readRes.sessions];
  nextQueue[idx] = nextRecord;

  const writeRes = writeQueueInternal(ls, uid, nextQueue);
  if (!writeRes.ok) {
    return { ...writeRes, updated: false };
  }

  return { ok: true, updated: true, record: nextRecord, count: nextQueue.length };
}

/**
 * Remove a single session from `luma_outbox_v1_<uid>` without affecting any other queued items.
 */
export function removePendingSession(uid, sessionId) {
  const uidCheck = validateUidGate(uid);
  if (!uidCheck.ok) return { ...uidCheck, removed: false };

  const cleanSessionId = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!cleanSessionId) {
    return { ok: false, removed: false, code: 'outbox/missing-session-id', message: 'Valid sessionId is required.' };
  }

  const ls = resolveLocalStorage();
  if (!ls) {
    return {
      ok: false,
      removed: false,
      code: 'outbox/storage-unavailable',
      message: 'Browser localStorage is unavailable.'
    };
  }

  const readRes = readQueueInternal(ls, uid);
  if (!readRes.ok) {
    return { ok: false, removed: false, code: readRes.code, message: readRes.message };
  }

  const filtered = readRes.sessions.filter((r) => r.sessionId !== cleanSessionId);
  const removed = filtered.length !== readRes.sessions.length;
  if (!removed) {
    return { ok: true, removed: false, count: readRes.sessions.length };
  }

  if (filtered.length === 0) {
    try {
      ls.removeItem(getOutboxStorageKey(uid));
      return { ok: true, removed: true, count: 0 };
    } catch (err) {
      return { ...classifyWriteError(err), removed: false };
    }
  }

  const writeRes = writeQueueInternal(ls, uid, filtered);
  if (!writeRes.ok) {
    return { ...writeRes, removed: false };
  }

  return { ok: true, removed: true, count: filtered.length };
}

/**
 * Count valid pending sessions currently queued for `uid`.
 */
export function getPendingSessionCount(uid) {
  const res = getPendingSessions(uid);
  if (!res.ok) {
    return { ok: false, count: 0, code: res.code, message: res.message };
  }
  return { ok: true, count: res.sessions.length };
}

/**
 * Explicitly remove all outbox entries for `uid` without touching any other user's key.
 */
export function clearPendingSessions(uid) {
  const uidCheck = validateUidGate(uid);
  if (!uidCheck.ok) return { ...uidCheck, cleared: false };

  const ls = resolveLocalStorage();
  if (!ls) {
    return {
      ok: false,
      cleared: false,
      code: 'outbox/storage-unavailable',
      message: 'Browser localStorage is unavailable.'
    };
  }

  try {
    ls.removeItem(getOutboxStorageKey(uid));
    return { ok: true, cleared: true };
  } catch (err) {
    return { ...classifyWriteError(err), cleared: false };
  }
}
