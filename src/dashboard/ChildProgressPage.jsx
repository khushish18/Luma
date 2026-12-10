import React from 'react';
import { Button } from '../components/Button';
import { LazyBoundary, lazyComponent } from '../components/LazyBoundary';
import { calculateSessionStars } from '../engine/rewards';

const ChildProgressCharts = lazyComponent(
  () => import('./ChildProgressCharts'),
  'ChildProgressCharts'
);
import {
  ArrowLeft,
  CheckCircle2,
  Star,
  Flame,
  Clock,
  Sparkles,
  Trophy,
  Play
} from 'lucide-react';

function formatPracticeTime(totalSeconds = 0) {
  if (!totalSeconds || totalSeconds <= 0) return '0m';
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const mins = Math.round(totalSeconds / 60);
  return `${mins}m`;
}

export function ChildProgressPage({
  displayName = 'Young Explorer',
  avatarInitial = 'Y',
  progress,
  sessions = [],
  loading = false,
  error = '',
  onRetry,
  gameProgressList = [],
  onSelectGame,
  onNavigateSection,
  getGameTitle,
  levelsLoading = false,
  levelsDisabled = false
}) {
  const completedSessions = sessions.filter((s) => s && s.completionStatus !== 'incomplete');

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-8">
      {/* Header + Child Profile */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-luma-border pb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-luma-yellow text-luma-navy font-display font-bold text-2xl flex items-center justify-center shadow-luma-sm">
            {avatarInitial}
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-luma-green">
              {displayName}&apos;s Journey
            </p>
            <h1 className="font-display text-3xl font-bold text-luma-navy mt-0.5">
              Your Progress
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="soft"
            size="sm"
            icon={Trophy}
            onClick={() => onNavigateSection && onNavigateSection('rewards')}
          >
            Rewards
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={ArrowLeft}
            onClick={() => onNavigateSection && onNavigateSection('home')}
          >
            Back to Home
          </Button>
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-luma-sage-soft border border-luma-sage rounded-3xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-luma-green">
              Completed Activities
            </p>
            <p className="font-display text-3xl font-bold text-luma-navy mt-1 tabular-nums">
              {progress.totalSessions}
            </p>
            <p className="text-xs font-semibold text-luma-navy-muted mt-0.5">
              {progress.uniqueGamesCount} of 8 games explored
            </p>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-white text-luma-green flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-luma-yellow-soft border border-luma-yellow/70 rounded-3xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-luma-navy-muted">
              Stars Earned
            </p>
            <p className="font-display text-3xl font-bold text-luma-navy mt-1 tabular-nums">
              {progress.starsEarned}
            </p>
            <p className="text-xs font-semibold text-luma-navy-muted mt-0.5">
              1–3 stars per session
            </p>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-white text-luma-navy flex items-center justify-center">
            <Star className="w-5 h-5 fill-luma-yellow" />
          </span>
        </div>

        <div className="bg-luma-peach-soft border border-luma-peach rounded-3xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-luma-navy-muted">
              Practice Streak
            </p>
            <p className="font-display text-3xl font-bold text-luma-navy mt-1 tabular-nums">
              {progress.currentStreakDays} {progress.currentStreakDays === 1 ? 'Day' : 'Days'}
            </p>
            <p className="text-xs font-semibold text-luma-navy-muted mt-0.5">
              Best: {progress.bestStreakDays || progress.currentStreakDays}{' '}
              {(progress.bestStreakDays || progress.currentStreakDays) === 1 ? 'day' : 'days'}
            </p>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-white text-luma-coral flex items-center justify-center">
            <Flame className="w-5 h-5" />
          </span>
        </div>

        <div className="bg-luma-blue-soft border border-luma-blue rounded-3xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-luma-green">
              Practice Time
            </p>
            <p className="font-display text-3xl font-bold text-luma-navy mt-1 tabular-nums">
              {formatPracticeTime(progress.totalDurationSeconds)}
            </p>
            <p className="text-xs font-semibold text-luma-navy-muted mt-0.5">
              Active calm focus
            </p>
          </div>
          <span className="w-11 h-11 rounded-2xl bg-white text-luma-green flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </span>
        </div>
      </div>

      {/* Loading, Error, Empty State or Visual Charts */}
      {loading && completedSessions.length === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-white rounded-3xl border border-luma-border p-10 text-center space-y-3 shadow-luma-sm"
        >
          <div className="w-9 h-9 border-4 border-luma-green border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-luma-navy-muted">
            Loading your progress...
          </p>
        </div>
      ) : error && completedSessions.length === 0 ? (
        <div className="bg-white rounded-3xl border border-luma-border p-10 text-center space-y-4 shadow-luma-sm">
          <h2 className="font-display text-xl font-bold text-luma-navy">
            Could Not Load Progress
          </h2>
          <p className="text-sm text-luma-navy-muted max-w-md mx-auto">{error}</p>
          {onRetry && (
            <Button variant="primary" size="sm" onClick={onRetry}>
              Try Again
            </Button>
          )}
        </div>
      ) : completedSessions.length === 0 ? (
        <div className="bg-white rounded-3xl border border-luma-border p-10 text-center space-y-4 shadow-luma-sm">
          <div className="w-14 h-14 rounded-2xl bg-luma-sage-soft text-luma-green flex items-center justify-center mx-auto">
            <Sparkles className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="font-display text-2xl font-bold text-luma-navy">
              Your Adventure Awaits!
            </h2>
            <p className="text-sm text-luma-navy-muted">
              Play your first Luma game to unlock your weekly activity chart, accuracy trends, and per-game milestones.
            </p>
          </div>
          <Button
            variant="terracotta"
            size="md"
            onClick={() => onNavigateSection && onNavigateSection('games')}
          >
            Browse 8 Activities
          </Button>
        </div>
      ) : (
        <LazyBoundary
          boundaryKey="child-progress-charts"
          compact
          loadingTitle="Loading progress charts..."
          loadingMessage="Preparing your weekly and accuracy graphs."
          errorTitle="Could not load progress charts right now"
        >
          <ChildProgressCharts
            completedSessions={completedSessions}
            weeklyActivity={progress.weeklyActivity}
          />
        </LazyBoundary>
      )}

      {/* Dedicated Game-Wise Progress Across All 8 Activities */}
      <div className="bg-white rounded-3xl border border-luma-border p-6 shadow-luma-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-xl font-bold text-luma-navy">
              Game-Wise Progress (All 8 Activities)
            </h2>
            <p className="text-xs text-luma-navy-soft">
              Each game tracks its own level, best score, latest accuracy, and recent history.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {gameProgressList.map((g) => (
            <div
              key={g.id}
              className="p-4 rounded-2xl bg-luma-cream border border-luma-border flex flex-col justify-between gap-3"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-luma-navy truncate">{g.title}</span>
                  <span className="text-xs font-extrabold text-luma-green bg-luma-sage-soft px-2.5 py-0.5 rounded-full">
                    Level {g.currentLevel}
                  </span>
                </div>

                {/* Level Progress Bar (1–5) */}
                <div className="flex items-center gap-1" aria-label={`Level ${g.currentLevel} of 5`}>
                  {[1, 2, 3, 4, 5].map((step) => (
                    <span
                      key={step}
                      className={`h-1.5 flex-1 rounded-full ${
                        step <= g.currentLevel ? 'bg-luma-green' : 'bg-luma-border'
                      }`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-1 text-center">
                  <div className="bg-white rounded-xl p-2 border border-luma-border/70">
                    <p className="text-[10px] font-bold text-luma-navy-soft uppercase">Sessions</p>
                    <p className="text-xs font-extrabold text-luma-navy tabular-nums">
                      {g.completedSessions}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl p-2 border border-luma-border/70">
                    <p className="text-[10px] font-bold text-luma-navy-soft uppercase">Best Score</p>
                    <p className="text-xs font-extrabold text-luma-navy tabular-nums">
                      {g.bestScore !== null ? g.bestScore : '--'}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl p-2 border border-luma-border/70">
                    <p className="text-[10px] font-bold text-luma-navy-soft uppercase">Latest</p>
                    <p className="text-xs font-extrabold text-luma-green tabular-nums">
                      {g.latestAccuracy !== null ? `${g.latestAccuracy}%` : '--'}
                    </p>
                  </div>
                </div>

                {/* Per-Game Recent History */}
                <div className="space-y-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-luma-navy-soft">
                    Recent History
                  </p>
                  {g.history && g.history.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {g.history.map((item, idx) => (
                        <span
                          key={item.sessionId || idx}
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-luma-border text-luma-navy tabular-nums"
                          title={`Level ${item.level} · Score ${item.score}`}
                        >
                          {item.accuracy}%
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-luma-navy-muted">No completed runs yet</p>
                  )}
                </div>
              </div>

              {onSelectGame && (
                <button
                  type="button"
                  disabled={levelsDisabled}
                  onClick={() => onSelectGame(g.id)}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-bold py-2 rounded-xl bg-white hover:bg-luma-sage-soft text-luma-green border border-luma-border transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{levelsLoading ? 'Loading level...' : `Play ${g.title}`}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Recent Completed Games */}
      {completedSessions.length > 0 && (
        <div className="bg-white rounded-3xl border border-luma-border overflow-hidden shadow-luma-sm">
          <div className="px-6 py-4 border-b border-luma-border flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-luma-navy">
              Recent Completed Games
            </h2>
            <span className="text-xs font-bold text-luma-navy-soft">
              Last {progress.recentSessions.length}
            </span>
          </div>
          <div className="divide-y divide-luma-border/70">
            {progress.recentSessions.map((sess) => {
              const stars = calculateSessionStars(sess);
              const dateLabel = new Date(sess.completedAt || sess.timestamp).toLocaleDateString([], {
                month: 'short',
                day: 'numeric'
              });
              const durationSecs = sess.duration ?? sess.durationSeconds ?? 0;
              return (
                <div
                  key={sess.sessionId}
                  className="px-6 py-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="w-4 h-4 text-luma-green flex-shrink-0" />
                    <div>
                      <p className="text-sm font-bold text-luma-navy">
                        {sess.gameName || sess.gameTitle || getGameTitle(sess.gameId)}
                      </p>
                      <p className="text-xs text-luma-navy-soft">
                        Level {sess.difficultyLevel ?? sess.level ?? 1} · Score {sess.score ?? 0} ·{' '}
                        {sess.accuracy ?? 0}% · {dateLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-luma-navy-muted tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      {durationSecs}s
                    </span>
                    <span className="inline-flex items-center gap-0.5" aria-label={`${stars} stars`}>
                      {Array.from({ length: stars }).map((_, idx) => (
                        <Star key={idx} className="w-4 h-4 fill-luma-yellow text-luma-navy" />
                      ))}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
