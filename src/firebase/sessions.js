import {
  collection,
  doc,
  getDoc,
  setDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  startAfter
} from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './config';
import { normalizeSessionRecord } from '../engine/metrics';

const LOCAL_STORAGE_SESSIONS_PREFIX = 'focusnest_sessions_';
const LOCAL_STORAGE_LEVELS_PREFIX = 'focusnest_levels_';
const LOCAL_STORAGE_PREFS_PREFIX = 'luma_prefs_';
export const DEFAULT_SESSION_PAGE_SIZE = 100;
export const MAX_SESSION_FETCH_PAGES = 100;

// In-memory cache for Firestore-backed levels so synchronous game renders stay fast
const cloudLevelsCache = new Map();

export function isDemoStorageUser(userId) {
  if (!isFirebaseConfigured || !db) return true;
  if (!userId) return true;
  return userId.startsWith('guest_') || userId.startsWith('demo_user_');
}

export function mapFirestoreError(err, fallbackMessage) {
  const code = err?.code || '';
  if (code === 'permission-denied') {
    return 'Access denied: you can only view or save records for your own account.';
  }
  if (code === 'unauthenticated') {
    return 'Please sign in again to sync your practice data.';
  }
  if (code === 'unavailable' || code === 'failed-precondition') {
    return 'Cloud storage is currently unreachable. Please check your internet connection and retry.';
  }
  if (err?.isFriendly) return err.message;
  return fallbackMessage;
}

function createFriendlyStorageError(message, code = 'storage/error') {
  const err = new Error(message);
  err.code = code;
  err.isFriendly = true;
  return err;
}

function assertAuthorizedUid(targetUid) {
  if (auth?.currentUser && auth.currentUser.uid !== targetUid) {
    throw createFriendlyStorageError(
      'Unauthorized access: session data is restricted to the signed-in account.',
      'permission-denied'
    );
  }
}

function extractSnapDocs(snap) {
  if (Array.isArray(snap?.docs)) {
    return snap.docs;
  }
  const docs = [];
  if (snap && typeof snap.forEach === 'function') {
    snap.forEach((docSnap) => docs.push(docSnap));
  }
  return docs;
}

function safeSortTimeMs(session) {
  const raw = session?.completedAt || session?.timestamp;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

export const SessionService = {
  async saveSession(userId, sessionData) {
    if (!sessionData || sessionData.completionStatus === 'incomplete') {
      return null;
    }

    const resolvedUserId = userId || sessionData.userId || sessionData.uid || 'guest';
    const payload = normalizeSessionRecord(sessionData, resolvedUserId);

    if (!isDemoStorageUser(resolvedUserId)) {
      assertAuthorizedUid(resolvedUserId);

      try {
        const ref = doc(db, 'users', resolvedUserId, 'sessions', payload.sessionId);
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          return normalizeSessionRecord(existingSnap.data(), resolvedUserId);
        }
        await setDoc(ref, payload);
        return payload;
      } catch (err) {
        throw createFriendlyStorageError(
          mapFirestoreError(err, 'Could not save your session to the cloud. Please try again.'),
          err?.code || 'firestore/write-error'
        );
      }
    }

    // Local Demo Mode persistence (isolated per userId)
    const key = LOCAL_STORAGE_SESSIONS_PREFIX + resolvedUserId;
    const existing = this.getLocalSessions(resolvedUserId);
    const duplicate = existing.find((s) => s.sessionId === payload.sessionId);
    if (duplicate) {
      return duplicate;
    }

    existing.push(payload);
    localStorage.setItem(key, JSON.stringify(existing));
    return payload;
  },

  getLocalSessions(userId) {
    if (!userId) return [];
    const key = LOCAL_STORAGE_SESSIONS_PREFIX + userId;
    const data = localStorage.getItem(key);
    if (!data) {
      return [];
    }
    try {
      const parsed = JSON.parse(data);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((s) => s && s.completionStatus !== 'incomplete')
        .map((s) => normalizeSessionRecord(s, userId));
    } catch {
      return [];
    }
  },

  async getUserSessions(userId, gameId = null, options = {}) {
    if (!userId) return [];

    const safePageSize = Math.max(
      1,
      Math.min(500, Math.round(Number(options?.pageSize) || DEFAULT_SESSION_PAGE_SIZE))
    );
    const rawMaxSessions = Number(options?.maxSessions);
    const safeMaxSessions =
      options?.maxSessions !== null &&
      options?.maxSessions !== undefined &&
      Number.isFinite(rawMaxSessions) &&
      rawMaxSessions > 0
        ? Math.round(rawMaxSessions)
        : null;
    const safeMaxPages = Math.max(
      1,
      Math.round(Number(options?.maxPages) || MAX_SESSION_FETCH_PAGES)
    );

    if (!isDemoStorageUser(userId)) {
      assertAuthorizedUid(userId);
      try {
        const colRef = collection(db, 'users', userId, 'sessions');
        const sessions = [];
        const seenDocIds = new Set();
        const seenSessionIds = new Set();
        const seenCursors = new Set();
        let lastDoc = null;
        let useCompositeQuery = Boolean(gameId);
        let pageCount = 0;

        while (pageCount < safeMaxPages) {
          const canBoundLimit = (!gameId || useCompositeQuery) && safeMaxSessions !== null;
          const remainingWanted = safeMaxSessions !== null ? Math.max(1, safeMaxSessions - sessions.length) : safePageSize;
          const requestLimit = canBoundLimit ? Math.min(safePageSize, remainingWanted) : safePageSize;

          const constraints = [];
          if (useCompositeQuery && gameId) {
            constraints.push(where('gameId', '==', gameId));
          }
          constraints.push(orderBy('timestamp', 'desc'));
          if (lastDoc) {
            constraints.push(startAfter(lastDoc));
          }
          constraints.push(limit(requestLimit));

          let snap;
          try {
            snap = await getDocs(query(colRef, ...constraints));
          } catch (queryErr) {
            if (useCompositeQuery && queryErr?.code === 'failed-precondition') {
              // Spark projects without custom composite indexes fall back to single-field timestamp cursor pagination
              useCompositeQuery = false;
              lastDoc = null;
              seenCursors.clear();
              pageCount = 0;
              continue;
            }
            throw queryErr;
          }

          const pageDocs = extractSnapDocs(snap);
          if (pageDocs.length === 0) {
            break;
          }

          for (const docSnap of pageDocs) {
            const docId = docSnap?.id || null;
            if (docId && seenDocIds.has(docId)) {
              continue;
            }
            const item = typeof docSnap?.data === 'function' ? docSnap.data() : null;
            if (!item || item.completionStatus === 'incomplete') {
              continue;
            }
            if (gameId && item.gameId !== gameId) {
              continue;
            }

            const normalized = normalizeSessionRecord(item, userId);
            if (normalized.sessionId && seenSessionIds.has(normalized.sessionId)) {
              continue;
            }

            if (docId) seenDocIds.add(docId);
            if (normalized.sessionId) seenSessionIds.add(normalized.sessionId);
            sessions.push(normalized);

            if (safeMaxSessions !== null && sessions.length >= safeMaxSessions) {
              break;
            }
          }

          if (safeMaxSessions !== null && sessions.length >= safeMaxSessions) {
            break;
          }

          if (pageDocs.length < requestLimit) {
            break;
          }

          const nextCursor = pageDocs[pageDocs.length - 1];
          const nextCursorId = nextCursor?.id || null;
          if (!nextCursor || (nextCursorId && seenCursors.has(nextCursorId))) {
            break;
          }
          if (nextCursorId) {
            seenCursors.add(nextCursorId);
          }
          lastDoc = nextCursor;
          pageCount += 1;
        }

        return sessions.sort((a, b) => safeSortTimeMs(a) - safeSortTimeMs(b));
      } catch (err) {
        throw createFriendlyStorageError(
          mapFirestoreError(err, 'Unable to load saved sessions from cloud storage right now.'),
          err?.code || 'firestore/read-error'
        );
      }
    }

    // Local Demo Mode read
    let sessions = this.getLocalSessions(userId);
    if (gameId) {
      sessions = sessions.filter((s) => s.gameId === gameId);
    }

    const sorted = sessions.sort((a, b) => safeSortTimeMs(a) - safeSortTimeMs(b));
    return safeMaxSessions !== null ? sorted.slice(-safeMaxSessions) : sorted;
  },

  async loadUserGameLevels(userId, options = {}) {
    const throwOnError = Boolean(options?.throwOnError);
    if (!userId) return {};
    if (!isDemoStorageUser(userId)) {
      assertAuthorizedUid(userId);
      try {
        const colRef = collection(db, 'users', userId, 'progress');
        const snap = await getDocs(colRef);
        const map = {};
        snap.forEach((docSnap) => {
          const data = docSnap.data();
          if (data && Number.isFinite(Number(data.level))) {
            map[docSnap.id] = Math.max(1, Math.min(5, Math.round(Number(data.level))));
          }
        });
        cloudLevelsCache.set(userId, map);
        return map;
      } catch (err) {
        if (throwOnError) {
          throw createFriendlyStorageError(
            mapFirestoreError(err, 'Unable to load your saved activity levels right now.'),
            err?.code || 'firestore/read-error'
          );
        }
        return cloudLevelsCache.get(userId) || {};
      }
    }

    const key = LOCAL_STORAGE_LEVELS_PREFIX + userId;
    try {
      const stored = localStorage.getItem(key);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  },

  getUserGameLevel(userId, gameId) {
    if (!userId || !gameId) return 1;

    if (!isDemoStorageUser(userId)) {
      const map = cloudLevelsCache.get(userId);
      return map?.[gameId] || 1;
    }

    const key = LOCAL_STORAGE_LEVELS_PREFIX + userId;
    const stored = localStorage.getItem(key);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (parsed[gameId]) return Math.max(1, Math.min(5, Number(parsed[gameId]) || 1));
      } catch {}
    }
    return 1;
  },

  async setUserGameLevel(userId, gameId, newLevel) {
    if (!userId || !gameId) {
      return {
        ok: false,
        level: 1,
        code: 'storage/invalid-argument',
        message: 'Missing account or activity details for adaptive level sync.'
      };
    }
    const parsedLevel = Number(newLevel);
    const clamped = Math.max(
      1,
      Math.min(5, Number.isFinite(parsedLevel) ? Math.round(parsedLevel) : 1)
    );

    if (!isDemoStorageUser(userId)) {
      assertAuthorizedUid(userId);
      const ref = doc(db, 'users', userId, 'progress', gameId);
      try {
        await setDoc(
          ref,
          {
            gameId,
            level: clamped,
            updatedAt: new Date().toISOString()
          },
          { merge: true }
        );
        // Commit cache strictly after Firestore write succeeds
        const currentMap = cloudLevelsCache.get(userId) || {};
        currentMap[gameId] = clamped;
        cloudLevelsCache.set(userId, currentMap);
        return { ok: true, level: clamped };
      } catch (err) {
        return {
          ok: false,
          level: this.getUserGameLevel(userId, gameId),
          code: err?.code || 'firestore/write-error',
          message: mapFirestoreError(
            err,
            'Session saved, but your next difficulty level could not sync right now.'
          )
        };
      }
    }

    try {
      const key = LOCAL_STORAGE_LEVELS_PREFIX + userId;
      let map = {};
      const stored = localStorage.getItem(key);
      if (stored) {
        try {
          map = JSON.parse(stored) || {};
        } catch {}
      }
      map[gameId] = clamped;
      localStorage.setItem(key, JSON.stringify(map));
      return { ok: true, level: clamped };
    } catch (err) {
      return {
        ok: false,
        level: this.getUserGameLevel(userId, gameId),
        code: err?.code || 'storage/write-error',
        message: 'Session saved, but your next difficulty level could not be saved locally.'
      };
    }
  },

  async saveUserPreferences(userId, prefs = {}) {
    if (!userId) return;
    if (!isDemoStorageUser(userId)) {
      assertAuthorizedUid(userId);
      try {
        const ref = doc(db, 'users', userId, 'preferences', 'accessibility');
        await setDoc(
          ref,
          { ...prefs, updatedAt: new Date().toISOString() },
          { merge: true }
        );
      } catch (err) {
        console.warn('Preferences sync notice:', err?.code || err?.message);
      }
      return;
    }

    localStorage.setItem(LOCAL_STORAGE_PREFS_PREFIX + userId, JSON.stringify(prefs));
  },

  async getUserPreferences(userId) {
    if (!userId) return null;
    if (!isDemoStorageUser(userId)) {
      assertAuthorizedUid(userId);
      try {
        const ref = doc(db, 'users', userId, 'preferences', 'accessibility');
        const snap = await getDoc(ref);
        return snap.exists() ? snap.data() : null;
      } catch {
        return null;
      }
    }

    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_PREFS_PREFIX + userId);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
};
