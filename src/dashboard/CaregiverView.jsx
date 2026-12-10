import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useOutboxSync } from '../context/OutboxSyncContext';
import { OutboxStatusBanner } from '../components/OutboxStatusBanner';
import { SessionService } from '../firebase/sessions';
import { LazyBoundary, lazyComponent } from '../components/LazyBoundary';

const AiCoachSection = lazyComponent(() => import('./AiCoachSection'), 'AiCoachSection');
import {
  CAREGIVER_GAMES_META,
  DATE_RANGE_OPTIONS,
  filterSessionsByDateRange,
  computeCaregiverKpis,
  computeWeeklyComparison,
  computeCaregiverGameAnalytics,
  generateCaregiverInsights
} from '../engine/caregiverAnalytics';
import {
  AccuracyTrendChart,
  ReactionTimeChart,
  WeeklyPatternChart,
  DifficultyProgressionChart
} from './ChartComponents';
import { Button } from '../components/Button';
import {
  Download,
  RefreshCw,
  ShieldCheck,
  Gamepad2,
  CheckCircle2,
  Clock,
  Target,
  Zap,
  Flame,
  Compass,
  Sparkles,
  ArrowUpDown,
  TrendingUp,
  TrendingDown,
  Minus,
  BarChart2,
  Play,
  Lock
} from 'lucide-react';

export function CaregiverView({ onSwitchToChild }) {
  const { currentUser, isDemoMode } = useAuth();
  const outbox = useOutboxSync();
  const uid = currentUser?.uid || 'guest_demo';
  const lastProcessedRevisionRef = useRef(outbox?.lastSyncEvent?.revision || 0);

  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'coach'
  const [allSessions, setAllSessions] = useState([]);
  const [selectedGameFilter, setSelectedGameFilter] = useState('all');
  const [dateRange, setDateRange] = useState('7d');
  const [sortOrder, setSortOrder] = useState('desc');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [exportNotice, setExportNotice] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [data] = await Promise.all([
        SessionService.getUserSessions(uid),
        SessionService.loadUserGameLevels(uid)
      ]);
      setAllSessions(data);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load caregiver session data right now.');
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  // Refresh caregiver analytics strictly after Firestore confirms queued outbox sessions synced
  useEffect(() => {
    const evt = outbox?.lastSyncEvent;
    if (!evt || evt.revision <= lastProcessedRevisionRef.current) return;
    lastProcessedRevisionRef.current = evt.revision;
    if (evt.uid === uid && evt.anySessionSynced) {
      loadSessions();
    }
  }, [outbox?.lastSyncEvent, uid, loadSessions]);

  const getLevelFn = useCallback(
    (gameId) => SessionService.getUserGameLevel(uid, gameId),
    [uid]
  );

  const dateFilteredSessions = filterSessionsByDateRange(allSessions, dateRange);
  const filteredSessions =
    selectedGameFilter === 'all'
      ? dateFilteredSessions
      : dateFilteredSessions.filter((s) => s.gameId === selectedGameFilter);

  const kpis = computeCaregiverKpis(allSessions, filteredSessions);
  const weeklyComp = computeWeeklyComparison(
    selectedGameFilter === 'all'
      ? allSessions
      : allSessions.filter((s) => s.gameId === selectedGameFilter)
  );
  const perGameAnalytics = computeCaregiverGameAnalytics(dateFilteredSessions, getLevelFn);
  const insights = generateCaregiverInsights(allSessions);

  const sortedRecentSessions = [...filteredSessions].sort((a, b) => {
    const ta = new Date(a.completedAt || a.timestamp).getTime();
    const tb = new Date(b.completedAt || b.timestamp).getTime();
    return sortOrder === 'desc' ? tb - ta : ta - tb;
  });

  const handleExportPdf = async () => {
    if (exportingPdf) return;
    setExportNotice('');
    setExportingPdf(true);
    try {
      const { exportCaregiverReportPdf } = await import('./WeeklyReportPdf');
      const res = exportCaregiverReportPdf(currentUser, allSessions, {
        dateRange,
        gameFilter: selectedGameFilter,
        getLevelFn
      });
      if (res && res.ok === false) {
        setExportNotice(res.message);
      }
    } catch (err) {
      setExportNotice(
        err?.message || 'Unable to load the PDF report generator right now. Please try again.'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-64px)] relative overflow-x-hidden bg-gradient-to-br from-[#FBF8F3] via-[#FDF9F4] to-[#F6F1FB] pr-page-bg">
      {/* Subtle decorative pastel background accents */}
      <div className="pointer-events-none select-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#ECE5FB]/55 blur-2xl pr-blob-primary" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-[#ECE5FB]/60 blur-2xl pr-blob-primary" />
        <div className="absolute -bottom-20 -right-16 w-72 h-72 rounded-full bg-[#FBEBD8]/55 blur-2xl pr-blob-secondary" />
        <svg
          className="hidden sm:block absolute bottom-6 left-6 w-12 h-12 text-[#F2D17B]/70 pr-brush-stroke"
          viewBox="0 0 48 48"
          fill="currentColor"
        >
          <path d="M12 36C12 21 21 12 36 12C36 27 27 36 12 36Z" />
        </svg>
        <svg
          className="hidden sm:block absolute bottom-6 right-6 w-12 h-12 text-[#F2D17B]/70 pr-brush-stroke"
          viewBox="0 0 48 48"
          fill="currentColor"
        >
          <path d="M36 36C36 21 27 12 12 12C12 27 21 36 36 36Z" />
        </svg>
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {outbox && (
          <OutboxStatusBanner
            isCloudUser={outbox.isCloudUser}
            pendingOutbox={outbox.pendingOutbox}
            isSyncingOutbox={outbox.isSyncingOutbox}
            outboxNotice={outbox.outboxNotice}
            outboxSuccessNotice={outbox.outboxSuccessNotice}
            onRetrySync={outbox.triggerManualSync}
            onDismissSuccess={outbox.dismissSuccessNotice}
            className=""
          />
        )}
        {/* Header & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#E7E2F1] pr-border">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#5B45AD] pr-text-accent">
              Caregiver Analytics
            </p>
            <h1 className="font-display text-2xl sm:text-[32px] font-bold text-[#1D1E42] tracking-tight mt-1 relative inline-block pr-text-main">
              Caregiver Overview
              <svg
                className="hidden sm:block absolute right-0 -bottom-1.5 w-[48%] h-2.5 text-[#F7D469] pointer-events-none pr-brush-stroke"
                viewBox="0 0 140 12"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M3 8.5C38 3 98 2.5 137 6.5"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
              </svg>
              <svg
                className="hidden sm:block absolute -top-2.5 -right-5 w-4 h-4 text-[#F3C853] pointer-events-none pr-brush-stroke"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M5 15L15 5M3 7L8 4M12 17L16 12"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </h1>
            <p className="text-xs sm:text-sm text-[#575A7B] mt-2 pr-text-muted">
              A clear picture of practice, progress and activity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Date Range Filter Pills */}
            <div
              role="group"
              aria-label="Filter analytics by date range"
              className="inline-flex flex-wrap items-center bg-white border border-[#E6E0F2] rounded-full p-1 shadow-[0_6px_18px_-10px_rgba(68,51,122,0.14)] max-w-full pr-card pr-border"
            >
              {DATE_RANGE_OPTIONS.map((opt) => {
                const active = dateRange === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDateRange(opt.id)}
                    aria-pressed={active}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                      active
                        ? 'bg-gradient-to-r from-[#5B45AD] to-[#6E56C7] text-white shadow-sm pr-btn-primary'
                        : 'text-[#1D1E42]/75 hover:text-[#1D1E42] hover:bg-[#F5F2FC] pr-text-muted pr-nav-item'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <select
              aria-label="Filter analytics by activity"
              value={selectedGameFilter}
              onChange={(e) => setSelectedGameFilter(e.target.value)}
              className="px-4 py-2 rounded-full bg-white border border-[#E6E0F2] text-xs sm:text-sm font-semibold text-[#1D1E42] shadow-[0_6px_18px_-10px_rgba(68,51,122,0.12)] focus:outline-none focus:ring-2 focus:ring-[#5B45AD]/40 pr-card pr-border pr-text-main"
            >
              <option value="all">All 8 Activities</option>
              {CAREGIVER_GAMES_META.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>

            <Button
              onClick={loadSessions}
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              title="Refresh statistics"
              className="!rounded-full !border-[#E6E0F2] !text-[#1D1E42] hover:!bg-[#F7F4FD] shadow-[0_6px_18px_-10px_rgba(68,51,122,0.12)] pr-btn-secondary"
            >
              Refresh
            </Button>

            <Button
              onClick={handleExportPdf}
              variant="primary"
              size="sm"
              icon={Download}
              disabled={allSessions.length === 0 || exportingPdf}
              className="!rounded-full !bg-gradient-to-r !from-[#5B45AD] !to-[#745CD0] hover:!from-[#4F3B9B] hover:!to-[#654EC0] !text-white shadow-[0_10px_22px_-10px_rgba(91,69,173,0.45)] pr-btn-primary"
            >
              {exportingPdf ? 'Preparing PDF...' : 'Export PDF'}
            </Button>
          </div>
        </div>

        {/* Caregiver Section Switcher */}
        <div
          role="tablist"
          aria-label="Caregiver workspace sections"
          className="inline-flex flex-wrap items-center gap-1.5 bg-white border border-[#E6E0F2] rounded-full p-1.5 shadow-[0_8px_24px_-12px_rgba(68,51,122,0.14)] max-w-full pr-card pr-border"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'overview'}
            onClick={() => setActiveTab('overview')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-colors ${
              activeTab === 'overview'
                ? 'bg-[#285A47] text-white shadow-sm pr-btn-primary'
                : 'text-[#1D1E42] hover:bg-[#F5F2FC] pr-text-main pr-nav-item'
            }`}
          >
            <BarChart2 className="w-4 h-4" aria-hidden="true" />
            <span>Overview &amp; Analytics</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'coach'}
            onClick={() => setActiveTab('coach')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-colors ${
              activeTab === 'coach'
                ? 'bg-[#285A47] text-white shadow-sm pr-btn-primary'
                : 'text-[#1D1E42] hover:bg-[#F5F2FC] pr-text-main pr-nav-item'
            }`}
          >
            <Sparkles
              className={`w-4 h-4 ${activeTab === 'coach' ? 'text-white' : 'text-[#5B45AD] pr-text-accent'}`}
              aria-hidden="true"
            />
            <span>Luma AI Coach</span>
          </button>
        </div>

      {activeTab === 'coach' && (
        <LazyBoundary
          boundaryKey="caregiver-ai-coach"
          compact
          loadingTitle="Loading Luma AI Coach..."
          loadingMessage="Preparing practice reflections and activity recommendations."
          errorTitle="Could not load Luma AI Coach right now"
          onBack={() => setActiveTab('overview')}
          backLabel="Back to Overview"
        >
          <AiCoachSection
            currentUser={currentUser}
            isDemoMode={isDemoMode}
            hasCompletedSessions={allSessions.length > 0}
            sessions={allSessions}
            getLevelFn={getLevelFn}
            sessionsSignature={`${allSessions.length}_${allSessions[allSessions.length - 1]?.sessionId || 'none'}`}
            dateRange={dateRange}
            deterministicInsights={insights}
          />
        </LazyBoundary>
      )}

      {activeTab === 'overview' && loadError && (
        <div
          role="alert"
          className="rounded-2xl bg-luma-peach-soft border border-luma-peach px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-luma-navy"
        >
          <span>{loadError}</span>
          <Button onClick={loadSessions} variant="secondary" size="sm" icon={RefreshCw}>
            Retry
          </Button>
        </div>
      )}

      {activeTab === 'overview' && exportNotice && (
        <div
          role="alert"
          className="rounded-2xl bg-luma-peach-soft border border-luma-peach px-4 py-3 text-xs font-semibold text-luma-navy"
        >
          {exportNotice}
        </div>
      )}

      {/* Initial Loading State */}
      {activeTab !== 'overview' ? null : loading && allSessions.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-white rounded-[24px] border border-[#EAE5F5] p-10 text-center space-y-3 shadow-[0_14px_38px_-14px_rgba(68,51,122,0.12)] pr-card pr-border"
        >
          <div className="w-9 h-9 border-4 border-[#285A47] border-t-transparent rounded-full animate-spin mx-auto pr-border" />
          <p className="text-sm font-semibold text-[#575A7B] pr-text-muted">
            Loading caregiver analytics...
          </p>
        </div>
      ) : loadError && allSessions.length === 0 ? (
        <div className="bg-white rounded-[24px] border border-[#EAE5F5] p-8 sm:p-12 text-center space-y-4 shadow-[0_14px_38px_-14px_rgba(68,51,122,0.12)] pr-card pr-border">
          <h2 className="font-display text-xl font-bold text-[#1D1E42] pr-text-main">
            Unable to Load Analytics Right Now
          </h2>
          <p className="text-sm text-[#575A7B] max-w-md mx-auto pr-text-muted">
            {loadError}
          </p>
          <Button onClick={loadSessions} variant="primary" size="sm" icon={RefreshCw} className="!rounded-full">
            Try Again
          </Button>
        </div>
      ) : !loading && allSessions.length === 0 ? (
        <div className="bg-white rounded-[24px] border border-[#EAE5F5] p-7 sm:p-12 shadow-[0_14px_38px_-14px_rgba(68,51,122,0.12)] pr-card pr-border">
          <div className="flex flex-col md:flex-row items-center justify-center gap-8 md:gap-12 max-w-4xl mx-auto">
            {/* Pure decorative pastel illustration */}
            <div className="relative flex-shrink-0 w-52 sm:w-60 h-44 flex items-center justify-center" aria-hidden="true">
              <div className="absolute inset-3 rounded-[40%] bg-[#F4EFFB] pr-surface" />
              <svg
                className="relative z-10 w-44 h-32 drop-shadow-[0_10px_20px_rgba(91,69,173,0.12)]"
                viewBox="0 0 180 128"
                fill="none"
              >
                <rect x="6" y="14" width="152" height="102" rx="18" fill="#FAF8FE" stroke="#DFD5F6" strokeWidth="2.5" className="pr-svg-card" />
                <line x1="26" y1="36" x2="62" y2="36" stroke="#DFD5F6" strokeWidth="4" strokeLinecap="round" className="pr-brush-stroke" />
                <line x1="26" y1="47" x2="48" y2="47" stroke="#E8E1FA" strokeWidth="4" strokeLinecap="round" className="pr-brush-stroke" />
                <rect x="28" y="80" width="20" height="20" rx="5" fill="#E8E1FA" className="pr-svg-bar-1" />
                <rect x="56" y="66" width="20" height="34" rx="5" fill="#DDD3F8" className="pr-svg-bar-2" />
                <rect x="84" y="54" width="20" height="46" rx="5" fill="#CFC1F4" className="pr-svg-bar-3" />
                <rect x="112" y="38" width="20" height="62" rx="5" fill="#B9A5EE" className="pr-svg-bar-4" />
              </svg>
              <svg
                className="absolute top-1 right-4 w-6 h-6 text-[#F5C64C] pr-brush-stroke"
                viewBox="0 0 24 24"
                fill="none"
              >
                <path
                  d="M6 17L12 5M11 19L19 10M3 10L7 6"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute bottom-2 right-4 z-20 w-12 h-12 rounded-2xl bg-white border border-[#EAE5F5] shadow-[0_8px_20px_-6px_rgba(68,51,122,0.18)] flex items-center justify-center text-[#5B45AD] pr-card pr-border pr-text-accent">
                <Gamepad2 className="w-6 h-6" />
              </div>
            </div>

            {/* Empty State Message + CTA */}
            <div className="text-center md:text-left max-w-md space-y-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#ECF6EB] text-[#285A47] flex items-center justify-center mx-auto md:mx-0 pr-highlight pr-text-accent">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl sm:text-[26px] font-bold text-[#1D1E42] leading-tight pr-text-main">
                  No Completed Sessions Yet
                </h2>
                <p className="text-sm text-[#575A7B] leading-relaxed pr-text-muted">
                  Analytics, weekly comparisons, and difficulty progression populate automatically once completed sessions are saved for this learner.
                </p>
              </div>
              {onSwitchToChild && (
                <div className="pt-1.5">
                  <Button
                    onClick={onSwitchToChild}
                    variant="terracotta"
                    size="md"
                    icon={Play}
                    className="!rounded-full px-6 shadow-[0_10px_24px_-10px_rgba(229,115,104,0.55)] pr-btn-primary"
                  >
                    Open Child Studio to Play
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
            <div className="bg-luma-sage-soft rounded-[24px] border border-luma-sage p-4 shadow-[0_8px_22px_-14px_rgba(40,90,71,0.18)]">
              <div className="flex items-center justify-between text-luma-green">
                <span className="text-[11px] font-extrabold uppercase tracking-wider">Sessions</span>
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <p className="font-display text-2xl font-bold text-luma-navy tabular-nums mt-1.5">
                {kpis.totalSessions}
              </p>
              <p className="text-[11px] text-luma-navy-muted mt-0.5">Completed runs</p>
            </div>

            <div className="bg-luma-blue-soft rounded-[24px] border border-luma-blue p-4 shadow-[0_8px_22px_-14px_rgba(68,51,122,0.16)]">
              <div className="flex items-center justify-between text-luma-green">
                <span className="text-[11px] font-extrabold uppercase tracking-wider">Practice Time</span>
                <Clock className="w-4 h-4" />
              </div>
              <p className="font-display text-2xl font-bold text-luma-navy tabular-nums mt-1.5">
                {kpis.totalActiveSeconds < 60 && kpis.totalActiveSeconds > 0
                  ? `${kpis.totalActiveSeconds}s`
                  : `${kpis.totalActiveMinutes}m`}
              </p>
              <p className="text-[11px] text-luma-navy-muted mt-0.5">Active duration</p>
            </div>

            <div className="bg-luma-peach-soft rounded-[24px] border border-luma-peach p-4 shadow-[0_8px_22px_-14px_rgba(200,90,70,0.16)]">
              <div className="flex items-center justify-between text-luma-coral">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-luma-navy-muted">
                  Avg Accuracy
                </span>
                <Target className="w-4 h-4" />
              </div>
              <p className="font-display text-2xl font-bold text-luma-navy tabular-nums mt-1.5">
                {kpis.averageAccuracy !== null ? `${kpis.averageAccuracy}%` : '--'}
              </p>
              <p className="text-[11px] text-luma-navy-muted mt-0.5">Filtered runs</p>
            </div>

            <div className="bg-luma-lavender-soft rounded-[24px] border border-luma-lavender p-4 shadow-[0_8px_22px_-14px_rgba(91,69,173,0.18)]">
              <div className="flex items-center justify-between text-luma-navy-muted">
                <span className="text-[11px] font-extrabold uppercase tracking-wider">Avg Reaction</span>
                <Zap className="w-4 h-4" />
              </div>
              <p className="font-display text-2xl font-bold text-luma-navy tabular-nums mt-1.5">
                {kpis.averageReactionTime !== null ? `${kpis.averageReactionTime}ms` : '--'}
              </p>
              <p className="text-[11px] text-luma-navy-muted mt-0.5">Timed games only</p>
            </div>

            <div className="bg-luma-yellow-soft rounded-[24px] border border-luma-yellow/70 p-4 shadow-[0_8px_22px_-14px_rgba(180,130,30,0.16)]">
              <div className="flex items-center justify-between text-luma-coral">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-luma-navy-muted">
                  Streak
                </span>
                <Flame className="w-4 h-4" />
              </div>
              <p className="font-display text-2xl font-bold text-luma-navy tabular-nums mt-1.5">
                {kpis.currentStreakDays} {kpis.currentStreakDays === 1 ? 'day' : 'days'}
              </p>
              <p className="text-[11px] text-luma-navy-muted mt-0.5">
                Best: {kpis.bestStreakDays}d
              </p>
            </div>

            <div className="bg-white rounded-[24px] border border-[#EAE5F5] pr-border p-4 shadow-[0_8px_22px_-14px_rgba(68,51,122,0.14)]">
              <div className="flex items-center justify-between text-luma-green">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-luma-navy-muted">
                  Games Tried
                </span>
                <Compass className="w-4 h-4" />
              </div>
              <p className="font-display text-2xl font-bold text-luma-navy tabular-nums mt-1.5">
                {kpis.gamesExplored} / {kpis.totalAvailableGames}
              </p>
              <p className="text-[11px] text-luma-navy-muted mt-0.5">In range</p>
            </div>
          </div>

          {/* Caregiver Rule-Based Insights + Weekly Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white rounded-[24px] border border-[#EAE5F5] pr-border p-6 shadow-[0_14px_38px_-14px_rgba(68,51,122,0.10)] space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-luma-sage-soft text-luma-green flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="font-display text-lg font-bold text-luma-navy">
                    Practice Insights
                  </h2>
                  <p className="text-xs text-luma-navy-soft">
                    Transparent observations generated strictly from saved sessions
                  </p>
                </div>
              </div>
              <ul className="space-y-2 pt-1">
                {insights.map((text, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-luma-navy bg-luma-cream rounded-2xl px-4 py-2.5 border border-luma-border/70"
                  >
                    <CheckCircle2 className="w-4 h-4 text-luma-green flex-shrink-0 mt-0.5" />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Previous Week Comparison */}
            <div className="bg-luma-cream-warm rounded-[24px] border border-[#EAE5F5] pr-border p-6 shadow-[0_14px_38px_-14px_rgba(68,51,122,0.10)] flex flex-col justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-luma-navy">
                  Weekly Comparison
                </h2>
                <p className="text-xs text-luma-navy-soft">
                  Last 7 days vs. previous 7-day window
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white rounded-2xl p-3.5 border border-luma-border">
                  <p className="text-[10px] font-bold uppercase text-luma-navy-soft">This Week</p>
                  <p className="font-display text-xl font-bold text-luma-navy tabular-nums">
                    {weeklyComp.currentWeekSessions} runs
                  </p>
                  <p className="text-[11px] text-luma-navy-muted tabular-nums">
                    {weeklyComp.currentWeekMinutes} min · {weeklyComp.currentWeekDaysActive} active days
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-3.5 border border-luma-border">
                  <p className="text-[10px] font-bold uppercase text-luma-navy-soft">Prior Week</p>
                  <p className="font-display text-xl font-bold text-luma-navy tabular-nums">
                    {weeklyComp.hasPreviousWeekData ? `${weeklyComp.previousWeekSessions} runs` : '--'}
                  </p>
                  <p className="text-[11px] text-luma-navy-muted tabular-nums">
                    {weeklyComp.hasPreviousWeekData
                      ? `${weeklyComp.previousWeekMinutes} min`
                      : 'No prior-week baseline'}
                  </p>
                </div>
              </div>

              <p className="text-xs font-semibold text-luma-navy-muted">
                {weeklyComp.hasPreviousWeekData
                  ? `${weeklyComp.sessionDelta >= 0 ? '+' : ''}${weeklyComp.sessionDelta} sessions (${
                      weeklyComp.sessionDeltaPct >= 0 ? '+' : ''
                    }${weeklyComp.sessionDeltaPct}%) vs. prior week`
                  : 'Previous-week baseline is not yet available—no percentage change is calculated.'}
              </p>
            </div>
          </div>

          {/* Interactive Charts Grid */}
          {filteredSessions.length === 0 ? (
            <div className="bg-white rounded-[24px] border border-[#EAE5F5] pr-border p-8 text-center space-y-3 shadow-[0_12px_30px_-14px_rgba(68,51,122,0.10)]">
              <p className="text-xs sm:text-sm text-luma-navy-muted">
                No completed sessions match the selected activity and date-range filter.
              </p>
              {(selectedGameFilter !== 'all' || dateRange !== 'all') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSelectedGameFilter('all');
                    setDateRange('all');
                  }}
                  className="!rounded-full"
                >
                  Reset Filters
                </Button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-[24px] p-6 border border-[#EAE5F5] pr-border shadow-[0_14px_38px_-14px_rgba(68,51,122,0.10)] flex flex-col justify-between">
                <div className="mb-4">
                  <h3 className="font-display text-lg font-bold text-luma-navy">
                    Weekly Activity &amp; Practice Time
                  </h3>
                  <p className="text-xs text-luma-navy-soft">
                    Completed sessions and active minutes over the past 7 days
                  </p>
                </div>
                <div className="h-60">
                  <WeeklyPatternChart
                    sessions={filteredSessions}
                    weeklyData={weeklyComp.currentWeekDaily}
                  />
                </div>
              </div>

              <div className="bg-white rounded-[24px] p-6 border border-[#EAE5F5] pr-border shadow-[0_14px_38px_-14px_rgba(68,51,122,0.10)] flex flex-col justify-between">
                <div className="mb-4">
                  <h3 className="font-display text-lg font-bold text-luma-navy">
                    Accuracy Over Time
                  </h3>
                  <p className="text-xs text-luma-navy-soft">
                    Session accuracy (%) across selected range
                  </p>
                </div>
                <div className="h-60">
                  <AccuracyTrendChart sessions={filteredSessions} />
                </div>
              </div>

              <div className="bg-white rounded-[24px] p-6 border border-[#EAE5F5] pr-border shadow-[0_14px_38px_-14px_rgba(68,51,122,0.10)] flex flex-col justify-between">
                <div className="mb-4">
                  <h3 className="font-display text-lg font-bold text-luma-navy">
                    Reaction Time Over Time
                  </h3>
                  <p className="text-xs text-luma-navy-soft">
                    Timed activities only (Focus Timer &amp; Calm Maze excluded)
                  </p>
                </div>
                <div className="h-60">
                  <ReactionTimeChart sessions={filteredSessions} />
                </div>
              </div>

              <div className="bg-white rounded-[24px] p-6 border border-[#EAE5F5] pr-border shadow-[0_14px_38px_-14px_rgba(68,51,122,0.10)] flex flex-col justify-between">
                <div className="mb-4">
                  <h3 className="font-display text-lg font-bold text-luma-navy">
                    Adaptive Difficulty Progression
                  </h3>
                  <p className="text-xs text-luma-navy-soft">
                    Task pacing levels (1–5) across recorded sessions
                  </p>
                </div>
                <div className="h-60">
                  <DifficultyProgressionChart sessions={filteredSessions} />
                </div>
              </div>
            </div>
          )}

          {/* Game-Wise Performance (All 8 Games) */}
          <div className="bg-white rounded-[24px] border border-[#EAE5F5] pr-border p-6 shadow-[0_14px_38px_-14px_rgba(68,51,122,0.10)] space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold text-luma-navy">
                Game-Wise Performance (All 8 Activities)
              </h2>
              <p className="text-xs text-luma-navy-soft">
                Metrics tailored per activity—reaction times appear only for timed games.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {perGameAnalytics.map((game) => (
                <div
                  key={game.id}
                  className="rounded-2xl bg-luma-cream border border-luma-border p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-luma-navy truncate">{game.title}</span>
                    <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-luma-sage-soft text-luma-green">
                      Level {game.currentLevel}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 text-center">
                    <div className="bg-white rounded-xl p-2 border border-luma-border/70">
                      <p className="text-[10px] font-bold uppercase text-luma-navy-soft">Sessions</p>
                      <p className="text-xs font-extrabold text-luma-navy tabular-nums">
                        {game.completedSessions}
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-luma-border/70">
                      <p className="text-[10px] font-bold uppercase text-luma-navy-soft">Best Score</p>
                      <p className="text-xs font-extrabold text-luma-navy tabular-nums">
                        {game.bestScore !== null ? game.bestScore : '--'}
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-luma-border/70">
                      <p className="text-[10px] font-bold uppercase text-luma-navy-soft">Latest Acc</p>
                      <p className="text-xs font-extrabold text-luma-green tabular-nums">
                        {game.latestAccuracy !== null ? `${game.latestAccuracy}%` : '--'}
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-2 border border-luma-border/70">
                      <p className="text-[10px] font-bold uppercase text-luma-navy-soft">Avg Acc</p>
                      <p className="text-xs font-extrabold text-luma-navy tabular-nums">
                        {game.averageAccuracy !== null ? `${game.averageAccuracy}%` : '--'}
                      </p>
                    </div>
                  </div>

                  {game.hasMeaningfulReactionTime && (
                    <p className="text-[11px] font-semibold text-luma-navy-muted tabular-nums">
                      Avg Reaction: {game.avgReactionTime !== null ? `${game.avgReactionTime}ms` : '--'}
                    </p>
                  )}

                  <p className="text-[11px] text-luma-navy-muted">{game.domainSummary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Adaptive Difficulty History */}
          <div className="bg-white rounded-[24px] border border-[#EAE5F5] pr-border overflow-hidden shadow-[0_14px_38px_-14px_rgba(68,51,122,0.10)]">
            <div className="px-6 py-4 border-b border-luma-border">
              <h2 className="font-display text-lg font-bold text-luma-navy">
                Adaptive Difficulty History
              </h2>
              <p className="text-xs text-luma-navy-soft">
                Pacing scales between Level 1 and Level 5 from each activity&apos;s recent accuracy to keep practice comfortable and engaging.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-luma-cream-warm text-luma-navy-soft font-bold uppercase tracking-wider border-b border-luma-border">
                  <tr>
                    <th className="py-3 px-6">Activity</th>
                    <th className="py-3 px-4">Current Level</th>
                    <th className="py-3 px-4">Previous Levels</th>
                    <th className="py-3 px-6">Progression</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-luma-border/60">
                  {perGameAnalytics.map((row) => (
                    <tr key={row.id} className="hover:bg-luma-cream/50 transition-colors">
                      <td className="py-3 px-6 font-bold text-luma-navy">{row.title}</td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-luma-sage-soft text-luma-green font-bold">
                          Level {row.currentLevel}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-luma-navy-muted tabular-nums">
                        {row.previousLevels.length > 0
                          ? row.previousLevels.slice(-5).map((lvl) => `L${lvl}`).join(' → ')
                          : '--'}
                      </td>
                      <td className="py-3 px-6">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-luma-navy">
                          {row.levelDirection === 'increased' && (
                            <TrendingUp className="w-3.5 h-3.5 text-luma-green" />
                          )}
                          {row.levelDirection === 'decreased' && (
                            <TrendingDown className="w-3.5 h-3.5 text-luma-coral" />
                          )}
                          {(row.levelDirection === 'maintained' ||
                            row.levelDirection === 'initial') && (
                            <Minus className="w-3.5 h-3.5 text-luma-navy-soft" />
                          )}
                          <span>{row.levelChangeSummary}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Sessions Table */}
          <div className="bg-white rounded-[24px] border border-[#EAE5F5] pr-border overflow-hidden shadow-[0_14px_38px_-14px_rgba(68,51,122,0.10)]">
            <div className="px-6 py-4 border-b border-luma-border flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-luma-navy">
                  Recent Sessions
                </h2>
                <p className="text-xs text-luma-navy-soft">
                  {sortedRecentSessions.length} completed record{sortedRecentSessions.length === 1 ? '' : 's'} shown
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSortOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-luma-cream border border-luma-border text-xs font-bold text-luma-navy hover:bg-luma-sage-soft transition-colors"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>Date: {sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}</span>
              </button>
            </div>

            {sortedRecentSessions.length === 0 ? (
              <div className="p-8 text-center text-xs text-luma-navy-muted">
                No completed sessions found for the current filters.
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-luma-cream-warm text-luma-navy-soft font-bold uppercase tracking-wider border-b border-luma-border">
                      <tr>
                        <th className="py-3 px-6">Date</th>
                        <th className="py-3 px-4">Game</th>
                        <th className="py-3 px-4">Difficulty</th>
                        <th className="py-3 px-4">Score</th>
                        <th className="py-3 px-4">Accuracy</th>
                        <th className="py-3 px-4">Duration</th>
                        <th className="py-3 px-6">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-luma-border/60 text-luma-navy font-semibold">
                      {sortedRecentSessions.slice(0, 20).map((s) => (
                        <tr key={s.sessionId} className="hover:bg-luma-cream/50 transition-colors">
                          <td className="py-3 px-6 whitespace-nowrap text-luma-navy-muted">
                            {new Date(s.completedAt || s.timestamp).toLocaleDateString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </td>
                          <td className="py-3 px-4 font-bold">
                            {s.gameName || s.gameTitle || s.gameId}
                          </td>
                          <td className="py-3 px-4 tabular-nums">
                            Level {s.difficultyLevel ?? s.level ?? 1}
                          </td>
                          <td className="py-3 px-4 tabular-nums">{s.score ?? 0}</td>
                          <td className="py-3 px-4 text-luma-green tabular-nums">
                            {s.accuracy ?? 0}%
                          </td>
                          <td className="py-3 px-4 text-luma-navy-muted tabular-nums">
                            {s.duration ?? s.durationSeconds ?? 0}s
                          </td>
                          <td className="py-3 px-6">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-luma-sage-soft text-luma-green text-[11px] font-bold capitalize">
                              {s.completionStatus || 'completed'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="sm:hidden divide-y divide-luma-border/70">
                  {sortedRecentSessions.slice(0, 20).map((s) => (
                    <div key={s.sessionId} className="p-4 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-luma-navy">
                          {s.gameName || s.gameTitle || s.gameId}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-luma-sage-soft text-luma-green text-[10px] font-bold capitalize">
                          {s.completionStatus || 'completed'}
                        </span>
                      </div>
                      <p className="text-luma-navy-soft">
                        {new Date(s.completedAt || s.timestamp).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </p>
                      <p className="text-luma-navy-muted tabular-nums">
                        Level {s.difficultyLevel ?? s.level ?? 1} · Score {s.score ?? 0} ·{' '}
                        {s.accuracy ?? 0}% · {s.duration ?? s.durationSeconds ?? 0}s
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Non-Diagnostic Transparency Footer */}
      <div className="bg-[#EEF4FE] rounded-[22px] border border-[#DCE6FA] px-5 py-4 sm:px-6 sm:py-5 flex items-center justify-between gap-4 pr-surface pr-border">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#1D1E42] font-bold text-sm pr-text-main">
            <ShieldCheck className="w-4 h-4 text-[#285A47] flex-shrink-0 pr-text-accent" />
            <span>Supportive Practice &amp; Privacy Note</span>
          </div>
          <p className="text-xs text-[#4E5174] leading-relaxed pr-text-muted">
            All caregiver analytics, adaptive levels, and exported PDF reports reflect recorded task practice only. Luma is an educational practice studio and does not diagnose, measure intelligence, or evaluate clinical conditions.
          </p>
        </div>
        <Lock className="hidden sm:block w-8 h-8 text-[#7A6BC4]/70 flex-shrink-0 pr-text-accent" aria-hidden="true" />
      </div>
      </div>
    </div>
  );
}
