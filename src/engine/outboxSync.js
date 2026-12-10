/**
 * Automatic & Manual Outbox Synchronization Engine (Phase 2C)
 * Coordinates safe FIFO outbox draining across auth restoration, online, visibility,
 * and manual retry triggers with in-tab mutex, navigator.locks cross-tab support,
 * strict UID checks before every write, and bounded retry/backoff for transient errors.
 */

import {
  getPendingSessions,
  updatePendingSession
} from './sessionOutbox';
import {
  loadAuthenticatedOutbox,
  retryQueuedOutboxEntry
} from './sessionPersistence';

export const MAX_AUTO_SYNC_ATTEMPTS = 5;
export const BASE_BACKOFF_MS = 2000;
export const MAX_BACKOFF_MS = 60000;
export const OUTBOX_LOCK_PREFIX = 'luma_outbox_sync_v1_';

const PERMANENT_ERROR_CODES = new Set([
  'permission-denied',
  'firestore/permission-denied',
  'invalid-argument',
  'firestore/invalid-argument',
  'out-of-range',
  'firestore/out-of-range',
  'unimplemented',
  'outbox/invalid-payload',
  'outbox/missing-session-id',
  'outbox/missing-game-id',
  'outbox/incomplete-session',
  'outbox/uid-mismatch'
]);

// Per-UID in-tab synchronization guard preventing overlapping runs within the same tab
const inFlightTabSyncs = new Map();

export function isOutboxSyncInFlight(uid) {
  return Boolean(uid && inFlightTabSyncs.has(uid));
}

export function classifyOutboxSyncError(errorCode = '', errorMessage = '') {
  const normalizedCode = typeof errorCode === 'string' ? errorCode.trim().toLowerCase() : '';
  const message =
    typeof errorMessage === 'string' && errorMessage.trim()
      ? errorMessage.trim()
      : 'Could not sync this session right now.';

  if (PERMANENT_ERROR_CODES.has(normalizedCode)) {
    return {
      category: 'permanent',
      code: normalizedCode,
      message
    };
  }

  return {
    category: 'transient',
    code: normalizedCode || 'firestore/write-error',
    message
  };
}

export function computeOutboxBackoffMs(attempts) {
  const num = Number(attempts);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, Math.max(0, Math.round(num) - 1)));
}

export function isEntryEligibleForSync(entry, mode = 'auto', nowMs = Date.now()) {
  if (!entry || !entry.payload) {
    return { eligible: false, reason: 'invalid' };
  }
  if (entry.status === 'failed_permanent') {
    return { eligible: false, reason: 'permanent-failure' };
  }
  if (mode === 'auto') {
    if ((entry.attempts || 0) >= MAX_AUTO_SYNC_ATTEMPTS) {
      return { eligible: false, reason: 'attempts-exhausted' };
    }
    if (Number.isFinite(Number(entry.nextRetryAt)) && Number(entry.nextRetryAt) > nowMs) {
      return { eligible: false, reason: 'backoff-pending' };
    }
  }
  return { eligible: true, reason: 'ready' };
}

/**
 * Coordinates cross-tab execution using navigator.locks when supported.
 * Falls back safely without claiming exclusive cross-tab ownership when unavailable.
 */
export async function acquireCrossTabOutboxLock(
  uid,
  task,
  locksApi = typeof globalThis !== 'undefined' ? globalThis.navigator?.locks : undefined
) {
  const lockName = `${OUTBOX_LOCK_PREFIX}${uid}`;

  if (locksApi && typeof locksApi.request === 'function') {
    try {
      return await locksApi.request(
        lockName,
        { mode: 'exclusive', ifAvailable: true },
        async (lock) => {
          if (!lock) {
            return {
              acquired: false,
              lockMode: 'web-locks',
              result: null
            };
          }
          const result = await task('web-locks');
          return {
            acquired: true,
            lockMode: 'web-locks',
            result
          };
        }
      );
    } catch (err) {
      if (err?.name === 'SecurityError' || err?.name === 'NotSupportedError') {
        const result = await task('fallback-shared');
        return {
          acquired: true,
          lockMode: 'fallback-shared',
          result
        };
      }
      throw err;
    }
  }

  // Fallback without exclusive cross-tab lock; relies on in-tab lock, queue re-reads, and idempotent sessionIds
  const result = await task('fallback-shared');
  return {
    acquired: true,
    lockMode: 'fallback-shared',
    result
  };
}

function summarizePendingState(sessions = []) {
  let permanentCount = 0;
  let exhaustedCount = 0;
  let earliestRetryAt = null;

  for (const entry of sessions) {
    if (entry?.status === 'failed_permanent') {
      permanentCount += 1;
    } else if ((entry?.attempts || 0) >= MAX_AUTO_SYNC_ATTEMPTS) {
      exhaustedCount += 1;
    } else if (Number.isFinite(Number(entry?.nextRetryAt))) {
      const candidate = Number(entry.nextRetryAt);
      if (earliestRetryAt === null || candidate < earliestRetryAt) {
        earliestRetryAt = candidate;
      }
    }
  }

  return {
    remainingCount: sessions.length,
    permanentCount,
    exhaustedCount,
    earliestRetryAt
  };
}

function safeUpdateSyncState(uid, sessionId, updates) {
  try {
    return updatePendingSession(uid, sessionId, updates);
  } catch {
    return { ok: false, updated: false, message: 'Could not update local queue status.' };
  }
}

/**
 * Drain eligible queued outbox entries FIFO for an authenticated cloud UID.
 */
export async function syncUserOutbox({
  uid,
  authenticatedUid,
  getAuthenticatedUid = null,
  enableOutbox = false,
  mode = 'auto',
  trigger = 'manual',
  syncedSessionIds = new Set(),
  sessionService,
  isStillActive = null,
  onSyncBeginProcessing = null,
  locksApi = typeof globalThis !== 'undefined' ? globalThis.navigator?.locks : undefined,
  nowFn = () => Date.now()
}) {
  const resolveLiveUid = () =>
    typeof getAuthenticatedUid === 'function' ? getAuthenticatedUid() : authenticatedUid;

  if (!enableOutbox || !uid) {
    return {
      ok: true,
      skipped: true,
      reason: 'outbox-disabled',
      trigger,
      mode,
      lockMode: 'none',
      processedCount: 0,
      completedCount: 0,
      anySessionSynced: false,
      syncedSessionIds: [],
      transientFailedCount: 0,
      permanentFailedCount: 0,
      exhaustedCount: 0,
      uidMismatch: false,
      remainingCount: 0,
      nextRetryAt: null,
      errorMessage: ''
    };
  }

  const liveStartUid = resolveLiveUid();
  if (!liveStartUid || liveStartUid !== uid) {
    return {
      ok: false,
      skipped: true,
      reason: 'uid-mismatch',
      trigger,
      mode,
      lockMode: 'none',
      processedCount: 0,
      completedCount: 0,
      anySessionSynced: false,
      syncedSessionIds: [],
      transientFailedCount: 0,
      permanentFailedCount: 0,
      exhaustedCount: 0,
      uidMismatch: true,
      remainingCount: 0,
      nextRetryAt: null,
      errorMessage: ''
    };
  }

  if (inFlightTabSyncs.has(uid)) {
    return {
      ok: true,
      skipped: true,
      reason: 'already-syncing-in-tab',
      trigger,
      mode,
      lockMode: 'in-tab-mutex',
      processedCount: 0,
      completedCount: 0,
      anySessionSynced: false,
      syncedSessionIds: [],
      transientFailedCount: 0,
      permanentFailedCount: 0,
      exhaustedCount: 0,
      uidMismatch: false,
      remainingCount: 0,
      nextRetryAt: null,
      errorMessage: ''
    };
  }

  const runPromise = (async () => {
    const lockOutcome = await acquireCrossTabOutboxLock(
      uid,
      async (lockMode) => {
        const liveUid = resolveLiveUid();
        if (!liveUid || liveUid !== uid || (typeof isStillActive === 'function' && !isStillActive())) {
          return {
            ok: false,
            skipped: true,
            reason: 'uid-mismatch',
            trigger,
            mode,
            lockMode,
            processedCount: 0,
            completedCount: 0,
            anySessionSynced: false,
            syncedSessionIds: [],
            transientFailedCount: 0,
            permanentFailedCount: 0,
            exhaustedCount: 0,
            uidMismatch: true,
            remainingCount: 0,
            nextRetryAt: null,
            errorMessage: ''
          };
        }

        const loaded = loadAuthenticatedOutbox({
          uid,
          authenticatedUid: liveUid,
          enableOutbox: true
        });

        if (!loaded.ok) {
          return {
            ok: false,
            skipped: false,
            reason: 'outbox-read-error',
            trigger,
            mode,
            lockMode,
            processedCount: 0,
            completedCount: 0,
            anySessionSynced: false,
            syncedSessionIds: [],
            transientFailedCount: 0,
            permanentFailedCount: 0,
            exhaustedCount: 0,
            uidMismatch: false,
            remainingCount: 0,
            nextRetryAt: null,
            errorMessage: loaded.outboxError || 'Unable to read pending offline sessions.'
          };
        }

        if (loaded.sessions.length === 0) {
          return {
            ok: true,
            skipped: false,
            reason: 'queue-empty',
            trigger,
            mode,
            lockMode,
            processedCount: 0,
            completedCount: 0,
            anySessionSynced: false,
            syncedSessionIds: [],
            transientFailedCount: 0,
            permanentFailedCount: 0,
            exhaustedCount: 0,
            uidMismatch: false,
            remainingCount: 0,
            nextRetryAt: null,
            errorMessage: ''
          };
        }

        let processedCount = 0;
        let completedCount = 0;
        let anySessionSynced = false;
        const syncedIdsList = [];
        let transientFailedCount = 0;
        let permanentFailedCount = 0;
        let uidMismatch = false;
        let lastErrorMessage = '';
        let notifiedProcessingStart = false;

        for (const candidate of loaded.sessions) {
          if (typeof isStillActive === 'function' && !isStillActive()) {
            break;
          }

          const currentLiveUid = resolveLiveUid();
          if (!currentLiveUid || currentLiveUid !== uid) {
            uidMismatch = true;
            break;
          }

          // Re-read entry before writing in case another action already removed or updated it
          const freshRead = getPendingSessions(uid);
          const freshEntry = freshRead.ok
            ? freshRead.sessions.find((s) => s.sessionId === candidate.sessionId)
            : candidate;

          if (!freshEntry) {
            continue;
          }

          if (
            freshEntry.uid !== uid ||
            freshEntry.payload?.uid !== uid ||
            freshEntry.payload?.userId !== uid
          ) {
            uidMismatch = true;
            lastErrorMessage = 'Account mismatch detected while checking pending session.';
            break;
          }

          const eligibility = isEntryEligibleForSync(freshEntry, mode, nowFn());
          if (!eligibility.eligible) {
            continue;
          }

          if (!notifiedProcessingStart) {
            notifiedProcessingStart = true;
            onSyncBeginProcessing?.(trigger, mode);
          }

          processedCount += 1;
          const res = await retryQueuedOutboxEntry({
            uid,
            authenticatedUid: currentLiveUid,
            getAuthenticatedUid: resolveLiveUid,
            entry: freshEntry,
            syncedSessionIds,
            sessionService
          });

          if (res.uidMismatch) {
            uidMismatch = true;
            lastErrorMessage = res.saveError || 'Account changed during synchronization.';
            break;
          }

          if (res.sessionSynced) {
            anySessionSynced = true;
            if (!syncedIdsList.includes(freshEntry.sessionId)) {
              syncedIdsList.push(freshEntry.sessionId);
            }
          }

          if (res.saveStatus === 'saved' && res.levelSyncStatus !== 'failed') {
            completedCount += 1;
            if (res.outboxWarning) {
              lastErrorMessage = res.outboxWarning;
            }
            continue;
          }

          const rawCode =
            res.errorCode ||
            (res.levelSyncStatus === 'failed' ? 'level-sync-failed' : 'firestore/write-error');
          const rawMsg =
            res.levelSyncStatus === 'failed'
              ? res.levelSyncWarning || 'Session saved, though difficulty level sync is pending.'
              : res.saveError || 'Could not sync this session right now.';

          if (rawCode === 'unauthenticated') {
            lastErrorMessage = rawMsg;
            break;
          }

          const classified = classifyOutboxSyncError(rawCode, rawMsg);
          lastErrorMessage = classified.message;

          if (classified.category === 'permanent') {
            permanentFailedCount += 1;
            safeUpdateSyncState(uid, freshEntry.sessionId, {
              status: 'failed_permanent',
              sessionSynced: Boolean(res.sessionSynced),
              levelSynced: false,
              nextRetryAt: null,
              lastErrorCode: classified.code,
              lastErrorMessage: classified.message
            });
          } else {
            transientFailedCount += 1;
            const nextAttempts = (freshEntry.attempts || 0) + 1;
            const nextRetryAt =
              nextAttempts >= MAX_AUTO_SYNC_ATTEMPTS
                ? null
                : nowFn() + computeOutboxBackoffMs(nextAttempts);

            safeUpdateSyncState(uid, freshEntry.sessionId, {
              status: 'pending',
              sessionSynced: Boolean(res.sessionSynced),
              levelSynced: false,
              nextRetryAt,
              lastErrorCode: classified.code,
              lastErrorMessage: classified.message
            });
            // Stop on transient error to preserve strict FIFO ordering and avoid flooding offline writes
            break;
          }
        }

        const postRead = getPendingSessions(uid);
        const postSummary = postRead.ok
          ? summarizePendingState(postRead.sessions)
          : { remainingCount: 0, permanentCount: 0, exhaustedCount: 0, earliestRetryAt: null };

        return {
          ok: !uidMismatch && transientFailedCount === 0 && permanentFailedCount === 0,
          skipped: false,
          reason: uidMismatch ? 'uid-mismatch' : 'completed',
          trigger,
          mode,
          lockMode,
          processedCount,
          completedCount,
          anySessionSynced,
          syncedSessionIds: syncedIdsList,
          transientFailedCount,
          permanentFailedCount: postSummary.permanentCount,
          exhaustedCount: postSummary.exhaustedCount,
          uidMismatch,
          remainingCount: postSummary.remainingCount,
          nextRetryAt: postSummary.earliestRetryAt,
          errorMessage: lastErrorMessage
        };
      },
      locksApi
    );

    if (!lockOutcome.acquired) {
      return {
        ok: true,
        skipped: true,
        reason: 'locked-by-other-tab',
        trigger,
        mode,
        lockMode: lockOutcome.lockMode,
        processedCount: 0,
        completedCount: 0,
        anySessionSynced: false,
        syncedSessionIds: [],
        transientFailedCount: 0,
        permanentFailedCount: 0,
        exhaustedCount: 0,
        uidMismatch: false,
        remainingCount: 0,
        nextRetryAt: null,
        errorMessage: ''
      };
    }

    return lockOutcome.result;
  })();

  inFlightTabSyncs.set(uid, runPromise);
  try {
    return await runPromise;
  } finally {
    if (inFlightTabSyncs.get(uid) === runPromise) {
      inFlightTabSyncs.delete(uid);
    }
  }
}

/**
 * Attaches browser online + visibilitychange listeners and manages bounded retry timers cleanly.
 */
export function attachOutboxAutoSyncListeners({
  getSyncOptions,
  onSyncBeginProcessing = null,
  onSyncComplete = null,
  win = typeof window !== 'undefined' ? window : null,
  doc = typeof document !== 'undefined' ? document : null,
  nowFn = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id)
}) {
  let disposed = false;
  let retryTimerId = null;

  const clearScheduledRetry = () => {
    if (retryTimerId !== null) {
      clearTimer(retryTimerId);
      retryTimerId = null;
    }
  };

  const scheduleBoundedRetry = (nextRetryAt) => {
    clearScheduledRetry();
    if (disposed || !Number.isFinite(Number(nextRetryAt))) return;
    const delayMs = Math.max(50, Number(nextRetryAt) - nowFn());
    retryTimerId = setTimer(() => {
      retryTimerId = null;
      if (!disposed) {
        void runSync('retry-timer', 'auto');
      }
    }, delayMs);
  };

  const runSync = async (trigger = 'auto', mode = 'auto') => {
    if (disposed) return null;
    const opts = typeof getSyncOptions === 'function' ? getSyncOptions() : null;
    if (!opts || !opts.enableOutbox || !opts.uid) return null;

    if (mode === 'manual') {
      clearScheduledRetry();
    }

    const result = await syncUserOutbox({
      ...opts,
      mode,
      trigger,
      nowFn,
      onSyncBeginProcessing: (trig, m) => {
        if (!disposed) {
          onSyncBeginProcessing?.(trig, m);
        }
      },
      isStillActive: () => {
        if (disposed) return false;
        return typeof opts.isStillActive === 'function' ? opts.isStillActive() : true;
      }
    });

    if (disposed) return result;
    await onSyncComplete?.(result, trigger, mode);

    if (!disposed && result && result.nextRetryAt && !result.uidMismatch) {
      scheduleBoundedRetry(result.nextRetryAt);
    }

    return result;
  };

  const handleOnline = () => {
    if (!disposed) {
      void runSync('online', 'auto');
    }
  };

  const handleVisibilityChange = () => {
    if (!disposed && doc && doc.visibilityState === 'visible') {
      void runSync('visibility', 'auto');
    }
  };

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('online', handleOnline);
  }
  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', handleVisibilityChange);
  }

  return {
    triggerSync: (trigger = 'auth', mode = 'auto') => runSync(trigger, mode),
    dispose: () => {
      disposed = true;
      clearScheduledRetry();
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('online', handleOnline);
      }
      if (doc && typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    }
  };
}
