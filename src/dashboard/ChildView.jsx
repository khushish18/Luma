import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { Sidebar, SIDEBAR_ITEMS } from '../components/Sidebar';
import { GameSelector } from '../games/GameSelector';
import { GamesLibrary, GAME_CATALOG } from '../games/GamesLibrary';
import { LazyBoundary, lazyComponent } from '../components/LazyBoundary';
import { ChildProgressPage } from './ChildProgressPage';
import { ChildRewardsPage } from './ChildRewardsPage';

const LAZY_GAME_COMPONENTS = {
  quickTap: lazyComponent(() => import('../games/QuickTap'), 'QuickTap'),
  goNoGo: lazyComponent(() => import('../games/GoNoGo'), 'GoNoGo'),
  patternSequence: lazyComponent(() => import('../games/PatternSequence'), 'PatternSequence'),
  memoryMatch: lazyComponent(() => import('../games/MemoryMatch'), 'MemoryMatch'),
  focusTimer: lazyComponent(() => import('../games/FocusTimer'), 'FocusTimer'),
  trailTracker: lazyComponent(() => import('../games/TrailTracker'), 'TrailTracker'),
  ruleSwitch: lazyComponent(() => import('../games/RuleSwitch'), 'RuleSwitch'),
  calmMaze: lazyComponent(() => import('../games/CalmMaze'), 'CalmMaze')
};
import { SessionSummaryModal } from '../components/SessionSummaryModal';
import { OutboxStatusBanner } from '../components/OutboxStatusBanner';
import { useOutboxSync, useOutboxSyncController } from '../context/OutboxSyncContext';
import { auth } from '../firebase/config';
import { SessionService, isDemoStorageUser } from '../firebase/sessions';
import {
  saveCompletedSessionFlow,
  retryCompletedSessionSave
} from '../engine/sessionPersistence';
import { isOutboxSyncInFlight } from '../engine/outboxSync';
import { generateSessionSummary } from '../engine/summary';
import { computeChildProgress, computeGameProgressList } from '../engine/childProgress';

export function ChildView({
  activeSection = 'home',
  navNonce = 0,
  onChangeSection,
  onTodayStatsChange
}) {
  const { currentUser, isDemoMode } = useAuth();
  const uid = currentUser?.uid || 'guest_demo';
  const isCloudUser = Boolean(
    currentUser &&
    !currentUser.isDemo &&
    !isDemoMode &&
    !isDemoStorageUser(uid)
  );
  const authenticatedUid = isCloudUser
    ? (auth ? (auth.currentUser?.uid || null) : (currentUser?.uid || null))
    : uid;
  const displayName = currentUser?.displayName || 'Young Explorer';
  const avatarInitial = displayName.trim().charAt(0).toUpperCase() || 'L';

  const [activeGameId, setActiveGameId] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [activeSidebarId, setActiveSidebarId] = useState('myWorld');
  const [completedSummary, setCompletedSummary] = useState(null);
  const [levelChangeInfo, setLevelChangeInfo] = useState(null);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState('saved'); // 'saved' | 'failed'
  const [saveError, setSaveError] = useState('');
  const [levelSyncWarning, setLevelSyncWarning] = useState('');
  const [isRetryingSave, setIsRetryingSave] = useState(false);
  const [retrySucceeded, setRetrySucceeded] = useState(false);
  const [lastSaveOutboxQueued, setLastSaveOutboxQueued] = useState(false);
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [storageNotice, setStorageNotice] = useState('');
  const [levelsStatus, setLevelsStatus] = useState(() => (isCloudUser ? 'loading' : 'loaded'));
  const [levelsError, setLevelsError] = useState('');
  const [hydratedLevels, setHydratedLevels] = useState({});
  const [hydratedForUid, setHydratedForUid] = useState(() => (isCloudUser ? null : uid));
  const activeUidRef = React.useRef(uid);
  activeUidRef.current = uid;
  const mountedRef = React.useRef(true);
  const hydrationRequestIdRef = React.useRef(0);
  const levelsStatusRef = React.useRef(levelsStatus);
  levelsStatusRef.current = levelsStatus;
  const hydratedForUidRef = React.useRef(hydratedForUid);
  hydratedForUidRef.current = hydratedForUid;
  const completedSessionIdsRef = React.useRef(new Set());
  const localSyncedSessionIdsRef = React.useRef(new Set());
  const pendingSaveRef = React.useRef(null);
  const retryingSaveRef = React.useRef(false);

  // Consume app-level OutboxSyncProvider when mounted under App; keep standalone fallback for isolated component tests
  const parentOutbox = useOutboxSync();
  const fallbackOutbox = useOutboxSyncController({
    disabled: Boolean(parentOutbox),
    externalSyncedIdsRef: localSyncedSessionIdsRef
  });
  const outbox = parentOutbox || fallbackOutbox;
  const syncedSessionIdsRef = parentOutbox ? parentOutbox.syncedSessionIdsRef : localSyncedSessionIdsRef;
  const lastProcessedRevisionRef = React.useRef(outbox.lastSyncEvent?.revision || 0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Reset all in-memory session/pending refs, hydrated levels & notices immediately when switching accounts
  useEffect(() => {
    hydrationRequestIdRef.current += 1;
    completedSessionIdsRef.current.clear();
    localSyncedSessionIdsRef.current.clear();
    pendingSaveRef.current = null;
    retryingSaveRef.current = false;
    setActiveGameId(null);
    setIsSummaryOpen(false);
    setCompletedSummary(null);
    setLevelChangeInfo(null);
    setSaveStatus('saved');
    setSaveError('');
    setLevelSyncWarning('');
    setStorageNotice('');
    setRetrySucceeded(false);
    setLastSaveOutboxQueued(false);
    setSessions([]);
    setHydratedLevels({});
    setHydratedForUid(isCloudUser ? null : uid);
    setLevelsError('');
    setLevelsStatus(isCloudUser ? 'loading' : 'loaded');
  }, [uid, isCloudUser]);

  useEffect(() => {
    setActiveGameId(null);
    setIsSummaryOpen(false);
    pendingSaveRef.current = null;
    setSaveStatus('saved');
    setSaveError('');
    setLevelSyncWarning('');
    setStorageNotice('');
    setRetrySucceeded(false);
    setLastSaveOutboxQueued(false);
    outbox.dismissSuccessNotice();
    if (activeSection === 'home') {
      setActiveSidebarId('myWorld');
      setSelectedCategory('all');
    } else if (activeSection === 'games' && activeSidebarId === 'myWorld') {
      setSelectedCategory('all');
    } else if (activeSection === 'progress' || activeSection === 'rewards') {
      setActiveSidebarId(null);
    }
  }, [activeSection, navNonce]);

  const refreshSessions = useCallback(async () => {
    const requestUid = uid;
    const requestCloud = isCloudUser;
    const requestId = ++hydrationRequestIdRef.current;

    setLoadingSessions(true);
    setStorageNotice('');
    const needsHydration =
      requestCloud && (levelsStatusRef.current !== 'loaded' || hydratedForUidRef.current !== requestUid);
    if (needsHydration) {
      setLevelsStatus('loading');
      setLevelsError('');
    }

    const [sessionsOutcome, levelsOutcome] = await Promise.allSettled([
      SessionService.getUserSessions(requestUid),
      SessionService.loadUserGameLevels(requestUid, { throwOnError: requestCloud })
    ]);

    if (
      !mountedRef.current ||
      activeUidRef.current !== requestUid ||
      hydrationRequestIdRef.current !== requestId
    ) {
      return;
    }

    if (sessionsOutcome.status === 'fulfilled') {
      setSessions(sessionsOutcome.value);
    } else {
      setStorageNotice(
        sessionsOutcome.reason?.message || 'Unable to load saved sessions right now.'
      );
    }

    if (levelsOutcome.status === 'fulfilled') {
      const rawMap =
        levelsOutcome.value && typeof levelsOutcome.value === 'object'
          ? levelsOutcome.value
          : {};
      const clamped = {};
      for (const [gId, val] of Object.entries(rawMap)) {
        const num = Number(val);
        if (Number.isFinite(num)) {
          clamped[gId] = Math.max(1, Math.min(5, Math.round(num)));
        }
      }
      setHydratedLevels(clamped);
      setHydratedForUid(requestUid);
      setLevelsStatus('loaded');
      setLevelsError('');
    } else if (requestCloud) {
      if (levelsStatusRef.current !== 'loaded' || hydratedForUidRef.current !== requestUid) {
        setLevelsStatus('error');
      }
      setLevelsError(
        levelsOutcome.reason?.message ||
          'Unable to load your saved activity levels right now. Please try again.'
      );
    } else {
      setHydratedForUid(requestUid);
      setLevelsStatus('loaded');
    }

    setLoadingSessions(false);
  }, [uid, isCloudUser]);

  useEffect(() => {
    refreshSessions();
  }, [refreshSessions]);

  // Refresh Firestore-confirmed sessions when app/fallback outbox sync persists new sessions for this UID
  useEffect(() => {
    const evt = outbox.lastSyncEvent;
    if (!evt || evt.revision <= lastProcessedRevisionRef.current) return;
    lastProcessedRevisionRef.current = evt.revision;
    if (evt.uid !== uid || !evt.anySessionSynced) return;

    const pendingModalSessionId = pendingSaveRef.current?.payload?.sessionId;
    if (pendingModalSessionId && evt.syncedSessionIds?.includes(pendingModalSessionId)) {
      pendingSaveRef.current = null;
      setSaveStatus('saved');
      setSaveError('');
      setRetrySucceeded(true);
      setLastSaveOutboxQueued(false);
    }

    refreshSessions();
  }, [outbox.lastSyncEvent, uid, refreshSessions]);

  const progress = computeChildProgress(sessions);

  useEffect(() => {
    if (onTodayStatsChange) {
      onTodayStatsChange({
        todayDone: progress.todayGamesCompleted,
        dailyGoal: progress.dailyGoalTarget
      });
    }
  }, [progress.todayGamesCompleted, progress.dailyGoalTarget, onTodayStatsChange]);

  const isLevelsReady = !isCloudUser || (levelsStatus === 'loaded' && hydratedForUid === uid);
  const isLevelsLoading = isCloudUser && (levelsStatus === 'loading' || (levelsStatus !== 'error' && hydratedForUid !== uid));
  const hasLevelsError = isCloudUser && levelsStatus === 'error' && hydratedForUid !== uid;

  const getGameLevel = (gameId) => {
    if (!gameId) return 1;
    if (isCloudUser && (levelsStatus !== 'loaded' || hydratedForUid !== uid)) {
      return null;
    }
    const fromState = hydratedLevels[gameId];
    if (Number.isFinite(fromState)) {
      return Math.max(1, Math.min(5, Math.round(fromState)));
    }
    return SessionService.getUserGameLevel(uid, gameId);
  };

  const handleLaunchGame = (gameId) => {
    if (!isLevelsReady || !gameId) {
      return;
    }
    setActiveGameId(gameId);
  };

  const getGameTitle = (id) => {
    const found = GAME_CATALOG.find((g) => g.id === id);
    return found ? found.title : id;
  };

  const handleGameComplete = async (rawMetrics) => {
    if (!rawMetrics || rawMetrics.completionStatus === 'incomplete') {
      return;
    }

    if (rawMetrics.sessionId && completedSessionIdsRef.current.has(rawMetrics.sessionId)) {
      return;
    }
    if (rawMetrics.sessionId) {
      completedSessionIdsRef.current.add(rawMetrics.sessionId);
    }

    const requestUid = uid;
    const requestAuthUid = isCloudUser ? authenticatedUid : uid;
    const requestEnableOutbox = isCloudUser;
    setStorageNotice('');
    setSaveError('');
    setLevelSyncWarning('');
    setRetrySucceeded(false);
    setLastSaveOutboxQueued(false);
    outbox.clearOutboxNotices();

    const result = await saveCompletedSessionFlow({
      uid: requestUid,
      authenticatedUid: requestAuthUid,
      enableOutbox: requestEnableOutbox,
      rawMetrics,
      gameTitle: getGameTitle(rawMetrics.gameId),
      currentLevel: getGameLevel(rawMetrics.gameId),
      cachedSessions: sessions,
      syncedSessionIds: syncedSessionIdsRef.current,
      sessionService: SessionService
    });

    if (!result || activeUidRef.current !== requestUid) {
      return;
    }

    if (requestEnableOutbox) {
      outbox.refreshPendingOutbox();
      if (result.outboxWarning) {
        outbox.setOutboxNotice(result.outboxWarning);
      }
    }

    if (result.saveStatus === 'saved') {
      pendingSaveRef.current = null;
      setSaveStatus('saved');
      setSaveError('');
      setStorageNotice('');
      setLastSaveOutboxQueued(false);
      setLevelSyncWarning(result.levelSyncWarning || '');
      await refreshSessions();
      if (activeUidRef.current !== requestUid) return;
      const summary = generateSessionSummary(
        result.savedSession,
        result.priorSessions,
        result.adaptiveResult
      );
      setCompletedSummary(summary);
      setLevelChangeInfo(result.adaptiveResult.change);
      setIsSummaryOpen(true);
      return;
    }

    // Save failed: keep UID-bound completed payload ready for retry inside modal (avoid stale page banner)
    pendingSaveRef.current = {
      uid: requestUid,
      payload: result.pendingPayload,
      adaptiveResult: result.adaptiveResult,
      priorSessions: result.priorSessions
    };
    setSaveStatus('failed');
    setSaveError(result.saveError);
    setLevelSyncWarning('');
    setStorageNotice('');
    setLastSaveOutboxQueued(Boolean(result.outboxSaved));

    const pendingSummary = generateSessionSummary(
      result.pendingPayload,
      result.priorSessions,
      result.adaptiveResult
    );
    setCompletedSummary(pendingSummary);
    setLevelChangeInfo(result.adaptiveResult.change);
    setIsSummaryOpen(true);
  };

  const handleRetrySave = async () => {
    if (retryingSaveRef.current || isOutboxSyncInFlight(uid) || !pendingSaveRef.current) {
      return;
    }

    const requestUid = uid;
    const requestAuthUid = isCloudUser ? authenticatedUid : uid;
    const requestEnableOutbox = isCloudUser;
    const { uid: pendingUid, payload, adaptiveResult, priorSessions } = pendingSaveRef.current;

    if (!pendingUid || pendingUid !== requestUid || (requestEnableOutbox && requestAuthUid !== requestUid)) {
      pendingSaveRef.current = null;
      setSaveStatus('failed');
      setSaveError('Active account changed. Previous session data was cleared for account safety.');
      setStorageNotice('');
      return;
    }

    retryingSaveRef.current = true;
    setIsRetryingSave(true);

    try {
      const retryResult = await retryCompletedSessionSave({
        uid: requestUid,
        authenticatedUid: requestAuthUid,
        getAuthenticatedUid: () =>
          requestEnableOutbox
            ? auth
              ? auth.currentUser?.uid || null
              : currentUser?.uid || null
            : requestUid,
        enableOutbox: requestEnableOutbox,
        pendingUid,
        pendingPayload: payload,
        adaptiveResult,
        syncedSessionIds: syncedSessionIdsRef.current,
        sessionService: SessionService
      });

      if (activeUidRef.current !== requestUid || retryResult.uidMismatch) {
        pendingSaveRef.current = null;
        if (activeUidRef.current === requestUid && retryResult.uidMismatch) {
          setSaveStatus('failed');
          setSaveError(retryResult.saveError);
        }
        return;
      }

      if (requestEnableOutbox) {
        outbox.refreshPendingOutbox();
        if (retryResult.outboxWarning) {
          outbox.setOutboxNotice(retryResult.outboxWarning);
        }
      }

      if (retryResult.saveStatus === 'saved') {
        pendingSaveRef.current = null;
        setSaveStatus('saved');
        setSaveError('');
        setStorageNotice('');
        setLastSaveOutboxQueued(false);
        setRetrySucceeded(true);
        setLevelSyncWarning(retryResult.levelSyncWarning || '');
        await refreshSessions();

        if (activeUidRef.current !== requestUid) return;
        const confirmedSummary = generateSessionSummary(
          retryResult.savedSession,
          priorSessions,
          adaptiveResult
        );
        setCompletedSummary(confirmedSummary);
      } else {
        pendingSaveRef.current = {
          uid: pendingUid,
          payload: retryResult.pendingPayload || payload,
          adaptiveResult,
          priorSessions
        };
        setSaveStatus('failed');
        setSaveError(retryResult.saveError);
        setRetrySucceeded(false);
        setStorageNotice('');
      }
    } finally {
      retryingSaveRef.current = false;
      setIsRetryingSave(false);
    }
  };

  const handleSyncPendingOutbox = async () => {
    if (retryingSaveRef.current || isOutboxSyncInFlight(uid) || !isCloudUser) {
      return;
    }
    await outbox.triggerManualSync();
  };

  const handlePlayAgain = () => {
    setIsSummaryOpen(false);
    pendingSaveRef.current = null;
    setSaveStatus('saved');
    setSaveError('');
    setLevelSyncWarning('');
    setStorageNotice('');
    setRetrySucceeded(false);
    setLastSaveOutboxQueued(false);
    outbox.refreshPendingOutbox();
    const current = activeGameId;
    setActiveGameId(null);
    setTimeout(() => setActiveGameId(current), 50);
  };

  const handleReturnHome = () => {
    setIsSummaryOpen(false);
    pendingSaveRef.current = null;
    setSaveStatus('saved');
    setSaveError('');
    setLevelSyncWarning('');
    setStorageNotice('');
    setRetrySucceeded(false);
    setLastSaveOutboxQueued(false);
    setActiveGameId(null);
    outbox.refreshPendingOutbox();
  };

  const handleExitActiveGame = () => {
    setActiveGameId(null);
    outbox.refreshPendingOutbox();
  };

  const handleSelectSidebarItem = (item) => {
    setActiveSidebarId(item.id);
    setSelectedCategory(item.filter || 'all');
    if (onChangeSection) {
      onChangeSection(item.section);
    }
  };

  const handleCategoryChange = (catId) => {
    setSelectedCategory(catId);
    const matchingSidebar = SIDEBAR_ITEMS.find((s) => s.filter === catId);
    if (matchingSidebar) {
      setActiveSidebarId(matchingSidebar.id);
    }
  };

  // Distraction-free Active Game Canvas
  if (activeGameId) {
    const ActiveGameComponent = LAZY_GAME_COMPONENTS[activeGameId];
    return (
      <div>
        {ActiveGameComponent ? (
          <LazyBoundary
            boundaryKey={`game-${activeGameId}`}
            loadingTitle={`Loading ${getGameTitle(activeGameId)}...`}
            loadingMessage="Getting your calm activity space ready."
            errorTitle={`Could not load ${getGameTitle(activeGameId)}`}
            onBack={handleExitActiveGame}
            backLabel="Back to Activities"
          >
            <ActiveGameComponent
              level={getGameLevel(activeGameId)}
              onComplete={handleGameComplete}
              onExit={handleExitActiveGame}
            />
          </LazyBoundary>
        ) : (
          <div className="max-w-md mx-auto my-12 bg-white rounded-3xl border border-luma-border p-8 text-center space-y-4">
            <h2 className="font-display text-xl font-bold text-luma-navy">
              Activity not found
            </h2>
            <p className="text-sm text-luma-navy-muted">
              Let&apos;s head back to pick a Luma activity.
            </p>
            <button
              type="button"
              onClick={handleExitActiveGame}
              className="px-5 py-2.5 rounded-2xl bg-luma-green text-white text-sm font-bold"
            >
              Back to Activities
            </button>
          </div>
        )}

        <SessionSummaryModal
          isOpen={isSummaryOpen}
          summary={completedSummary}
          levelChange={levelChangeInfo}
          saveStatus={saveStatus}
          saveError={saveError}
          levelSyncWarning={levelSyncWarning}
          isOutboxQueued={lastSaveOutboxQueued}
          isRetrying={isRetryingSave}
          retrySucceeded={retrySucceeded}
          onRetrySave={handleRetrySave}
          onPlayAgain={handlePlayAgain}
          onReturnHome={handleReturnHome}
        />
      </div>
    );
  }

  // Isolated per-game progress summary for all 8 activities
  const gameProgressList = computeGameProgressList(sessions, GAME_CATALOG, getGameLevel);

  return (
    <div className="max-w-[1440px] mx-auto flex flex-col lg:flex-row min-h-[calc(100vh-64px)] bg-[#FBF9FE] pr-page-bg">
      {/* Left Vertical Sidebar (Desktop) + Spaces Strip (Mobile/Tablet) */}
      <Sidebar
        activeSidebarId={activeSidebarId}
        onSelectSidebarItem={handleSelectSidebarItem}
        todayDone={progress.todayGamesCompleted}
        dailyGoal={progress.dailyGoalTarget}
        onOpenRewards={() => onChangeSection && onChangeSection('rewards')}
      />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0">
        <OutboxStatusBanner
          isCloudUser={outbox.isCloudUser}
          pendingOutbox={outbox.pendingOutbox}
          isSyncingOutbox={outbox.isSyncingOutbox}
          outboxNotice={outbox.outboxNotice}
          outboxSuccessNotice={outbox.outboxSuccessNotice}
          onRetrySync={handleSyncPendingOutbox}
          onDismissSuccess={outbox.dismissSuccessNotice}
        />
        {isLevelsLoading && (
          <div
            data-testid="levels-loading-banner"
            role="status"
            aria-live="polite"
            className="max-w-6xl mx-auto px-4 sm:px-6 pt-4"
          >
            <div className="rounded-2xl bg-luma-blue-soft border border-luma-blue px-4 py-3 flex items-center gap-3 text-xs font-semibold text-luma-navy">
              <span className="w-4 h-4 border-2 border-luma-green border-t-transparent rounded-full animate-spin flex-shrink-0" />
              <span>Loading your saved activity levels so every game starts at the right pace...</span>
            </div>
          </div>
        )}
        {hasLevelsError && (
          <div
            data-testid="levels-error-banner"
            role="alert"
            className="max-w-6xl mx-auto px-4 sm:px-6 pt-4"
          >
            <div className="rounded-2xl bg-luma-peach-soft border border-luma-peach px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-luma-navy">
              <span>
                {levelsError ||
                  'Unable to load your saved activity levels right now. Please retry before launching a game.'}
              </span>
              <button
                type="button"
                onClick={refreshSessions}
                className="px-3 py-1 rounded-xl bg-white border border-luma-border text-luma-navy font-bold hover:bg-luma-cream transition-colors"
              >
                Retry Levels
              </button>
            </div>
          </div>
        )}
        {storageNotice && (
          <div
            role="alert"
            className="max-w-6xl mx-auto px-4 sm:px-6 pt-4"
          >
            <div className="rounded-2xl bg-luma-peach-soft border border-luma-peach px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-luma-navy">
              <span>{storageNotice}</span>
              <button
                type="button"
                onClick={() => {
                  if (pendingSaveRef.current && pendingSaveRef.current.uid === uid) {
                    handleRetrySave();
                  } else {
                    refreshSessions();
                  }
                }}
                className="px-3 py-1 rounded-xl bg-white border border-luma-border text-luma-navy font-bold hover:bg-luma-cream transition-colors"
              >
                Retry
              </button>
            </div>
          </div>
        )}
        {/* 1. ACTIVITIES / GAMES VIEW */}
        {activeSection === 'games' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-6">
            <GamesLibrary
              onSelectGame={handleLaunchGame}
              getGameLevel={getGameLevel}
              progress={progress}
              selectedCategory={selectedCategory}
              onSelectCategory={handleCategoryChange}
              levelsLoading={isLevelsLoading}
              levelsDisabled={!isLevelsReady}
            />
          </div>
        )}

        {/* 2. PROGRESS PAGE */}
        {activeSection === 'progress' && (
          <ChildProgressPage
            displayName={displayName}
            avatarInitial={avatarInitial}
            progress={progress}
            sessions={sessions}
            loading={loadingSessions}
            error={storageNotice}
            onRetry={refreshSessions}
            gameProgressList={gameProgressList}
            onSelectGame={handleLaunchGame}
            onNavigateSection={onChangeSection}
            getGameTitle={getGameTitle}
            levelsLoading={isLevelsLoading}
            levelsDisabled={!isLevelsReady}
          />
        )}

        {/* 3. REWARDS PAGE */}
        {activeSection === 'rewards' && (
          <ChildRewardsPage
            progress={progress}
            loading={loadingSessions}
            error={storageNotice}
            onRetry={refreshSessions}
            onNavigateSection={onChangeSection}
          />
        )}

        {/* 4. HOME VIEW (Hero + Daily Progress Strip + Activity Library) */}
        {activeSection !== 'games' && activeSection !== 'progress' && activeSection !== 'rewards' && (
          <GameSelector
            uid={uid}
            onSelectGame={handleLaunchGame}
            getGameLevel={getGameLevel}
            progress={progress}
            onNavigateSection={onChangeSection}
            selectedCategory={selectedCategory}
            onSelectCategory={handleCategoryChange}
            levelsLoading={isLevelsLoading}
            levelsDisabled={!isLevelsReady}
          />
        )}
      </div>
    </div>
  );
}
