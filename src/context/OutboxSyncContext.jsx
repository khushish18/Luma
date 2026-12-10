import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { auth } from '../firebase/config';
import { SessionService, isDemoStorageUser } from '../firebase/sessions';
import { loadAuthenticatedOutbox } from '../engine/sessionPersistence';
import {
  attachOutboxAutoSyncListeners,
  isOutboxSyncInFlight
} from '../engine/outboxSync';

const OutboxSyncContext = createContext(null);

/**
 * Shared outbox synchronization controller hook.
 * Used once at the app shell level via <OutboxSyncProvider> so sync stays active across
 * Child and Caregiver views, with an isolated fallback when ChildView renders standalone in tests.
 */
export function useOutboxSyncController({
  disabled = false,
  externalSyncedIdsRef = null
} = {}) {
  const authCtx = useAuth();
  const currentUser = authCtx?.currentUser || null;
  const isDemoMode = authCtx?.isDemoMode ?? false;

  const uid = currentUser?.uid || null;
  const isCloudUser = Boolean(
    !disabled &&
    currentUser &&
    !currentUser.isDemo &&
    !isDemoMode &&
    !isDemoStorageUser(uid)
  );
  const authenticatedUid = isCloudUser
    ? (auth ? (auth.currentUser?.uid || null) : (currentUser?.uid || null))
    : null;

  const [pendingOutbox, setPendingOutbox] = useState([]);
  const [isSyncingOutbox, setIsSyncingOutbox] = useState(false);
  const [outboxNotice, setOutboxNotice] = useState('');
  const [outboxSuccessNotice, setOutboxSuccessNotice] = useState('');
  const [lastSyncEvent, setLastSyncEvent] = useState({
    revision: 0,
    uid: null,
    anySessionSynced: false,
    syncedSessionIds: []
  });

  const activeUidRef = useRef(uid);
  activeUidRef.current = uid;
  const fallbackSyncedIdsRef = useRef(new Set());
  const syncedSessionIdsRef = externalSyncedIdsRef || fallbackSyncedIdsRef;
  const controllerRef = useRef(null);

  const refreshPendingOutbox = useCallback(() => {
    if (disabled || !isCloudUser || !authenticatedUid || authenticatedUid !== uid) {
      setPendingOutbox([]);
      return [];
    }
    const res = loadAuthenticatedOutbox({
      uid,
      authenticatedUid,
      enableOutbox: true
    });
    if (!res.ok && res.outboxError) {
      setOutboxNotice(res.outboxError);
    }
    const list = res.sessions || [];
    setPendingOutbox(list);
    return list;
  }, [disabled, uid, isCloudUser, authenticatedUid]);

  // Reset UI & tracked sync state immediately on sign-out or account change without touching disk queues
  useEffect(() => {
    if (disabled) return;
    syncedSessionIdsRef.current.clear();
    setPendingOutbox([]);
    setIsSyncingOutbox(false);
    setOutboxNotice('');
    setOutboxSuccessNotice('');
  }, [disabled, uid, syncedSessionIdsRef]);

  useEffect(() => {
    refreshPendingOutbox();
  }, [refreshPendingOutbox]);

  // Attach automatic listeners (auth restore/change, online, visibilitychange) strictly for valid cloud UID
  useEffect(() => {
    if (disabled || !isCloudUser || !authenticatedUid || authenticatedUid !== uid) {
      controllerRef.current = null;
      return undefined;
    }

    let cancelled = false;
    const requestUid = uid;

    const controller = attachOutboxAutoSyncListeners({
      getSyncOptions: () => ({
        uid: requestUid,
        authenticatedUid,
        getAuthenticatedUid: () =>
          auth ? (auth.currentUser?.uid || null) : (currentUser?.uid || null),
        enableOutbox: true,
        syncedSessionIds: syncedSessionIdsRef.current,
        sessionService: SessionService,
        isStillActive: () => !cancelled && activeUidRef.current === requestUid
      }),
      onSyncBeginProcessing: () => {
        if (!cancelled && activeUidRef.current === requestUid) {
          setIsSyncingOutbox(true);
        }
      },
      onSyncComplete: async (result, _trigger, mode) => {
        if (cancelled || activeUidRef.current !== requestUid || !result) return;

        if (result.reason !== 'already-syncing-in-tab') {
          setIsSyncingOutbox(false);
        }

        if (result.skipped) {
          if (result.uidMismatch) {
            setPendingOutbox([]);
          }
          return;
        }

        const remaining = refreshPendingOutbox();

        if (result.anySessionSynced) {
          setLastSyncEvent((prev) => ({
            revision: prev.revision + 1,
            uid: requestUid,
            anySessionSynced: true,
            syncedSessionIds: [...(result.syncedSessionIds || [])]
          }));
        }

        if (result.completedCount > 0 && remaining.length === 0) {
          setOutboxNotice('');
          setOutboxSuccessNotice(
            result.completedCount === 1
              ? '1 pending session synced to your account.'
              : `${result.completedCount} pending sessions synced to your account.`
          );
        } else if (result.permanentFailedCount > 0) {
          setOutboxSuccessNotice('');
          setOutboxNotice(
            result.errorMessage ||
              `${result.permanentFailedCount} queued item(s) require attention and were paused from automatic retry.`
          );
        } else if (result.errorMessage && (mode === 'manual' || result.processedCount > 0)) {
          setOutboxSuccessNotice('');
          setOutboxNotice(result.errorMessage);
        }
      }
    });

    controllerRef.current = controller;
    void controller.triggerSync('auth', 'auto');

    return () => {
      cancelled = true;
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
      controller.dispose();
    };
  }, [
    disabled,
    uid,
    isCloudUser,
    authenticatedUid,
    currentUser?.uid,
    refreshPendingOutbox,
    syncedSessionIdsRef
  ]);

  const triggerManualSync = useCallback(async () => {
    if (disabled || !isCloudUser || !uid || isOutboxSyncInFlight(uid)) {
      return null;
    }
    if (controllerRef.current) {
      return controllerRef.current.triggerSync('manual', 'manual');
    }
    setOutboxNotice('Please sign in with the matching account before syncing pending sessions.');
    setPendingOutbox([]);
    return null;
  }, [disabled, isCloudUser, uid]);

  const clearOutboxNotices = useCallback(() => {
    setOutboxNotice('');
    setOutboxSuccessNotice('');
  }, []);

  const dismissSuccessNotice = useCallback(() => {
    setOutboxSuccessNotice('');
  }, []);

  return {
    uid,
    isCloudUser,
    authenticatedUid,
    pendingOutbox,
    isSyncingOutbox,
    outboxNotice,
    outboxSuccessNotice,
    lastSyncEvent,
    syncedSessionIdsRef,
    refreshPendingOutbox,
    triggerManualSync,
    clearOutboxNotices,
    dismissSuccessNotice,
    setOutboxNotice
  };
}

export function OutboxSyncProvider({ children }) {
  const value = useOutboxSyncController({ disabled: false });
  return (
    <OutboxSyncContext.Provider value={value}>
      {children}
    </OutboxSyncContext.Provider>
  );
}

export function useOutboxSync() {
  return useContext(OutboxSyncContext);
}
