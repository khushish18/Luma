import React from 'react';
import { Button } from '../components/Button';
import { ArrowLeft, Star, Trophy, Lock, Sparkles, BarChart2, CheckCircle2 } from 'lucide-react';

export function ChildRewardsPage({
  progress,
  loading = false,
  error = '',
  onRetry,
  onNavigateSection
}) {
  const rewards = progress?.rewards || {
    starsEarned: progress?.starsEarned || 0,
    achievements: progress?.badges || [],
    unlockedAchievements: (progress?.badges || []).filter((b) => b.unlocked),
    lockedAchievements: (progress?.badges || []).filter((b) => !b.unlocked),
    unlockedCount: (progress?.badges || []).filter((b) => b.unlocked).length,
    milestones: [],
    encouragementMessage: 'Complete calm activities at your own pace to collect stars and badges!'
  };

  const totalAchievements = rewards.achievements.length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-luma-border pb-6">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-luma-coral">
            Keepsake Collection
          </p>
          <h1 className="font-display text-3xl font-bold text-luma-navy mt-1">
            Stars &amp; Rewards
          </h1>
          <p className="text-sm text-luma-navy-muted mt-1">
            Every completed session earns stars and unlocks badges automatically.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="soft"
            size="sm"
            icon={BarChart2}
            onClick={() => onNavigateSection && onNavigateSection('progress')}
          >
            Your Progress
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

      {/* Loading / Error State when fetching initially */}
      {loading && rewards.completedCount === 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="bg-white rounded-3xl border border-luma-border p-10 text-center space-y-3 shadow-luma-sm"
        >
          <div className="w-9 h-9 border-4 border-luma-green border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-luma-navy-muted">
            Loading your stars and achievements...
          </p>
        </div>
      ) : error && rewards.completedCount === 0 ? (
        <div className="bg-white rounded-3xl border border-luma-border p-10 text-center space-y-4 shadow-luma-sm">
          <h2 className="font-display text-xl font-bold text-luma-navy">
            Could Not Load Rewards
          </h2>
          <p className="text-sm text-luma-navy-muted max-w-md mx-auto">{error}</p>
          {onRetry && (
            <Button variant="primary" size="sm" onClick={onRetry}>
              Try Again
            </Button>
          )}
        </div>
      ) : null}

      {/* Top Celebration Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div className="bg-luma-yellow-soft border border-luma-yellow/80 rounded-3xl p-6 flex items-center justify-between shadow-luma-sm">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-luma-navy-muted">
              Total Stars Earned
            </p>
            <p className="font-display text-4xl font-bold text-luma-navy mt-1 tabular-nums">
              {rewards.starsEarned}
            </p>
            <p className="text-xs font-semibold text-luma-navy-muted mt-1">
              3 stars for 90%+ · 2 stars for 75%+ · 1 star for every completed session
            </p>
          </div>
          <span className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center flex-shrink-0">
            <Star className="w-8 h-8 fill-luma-yellow text-luma-navy" />
          </span>
        </div>

        <div className="bg-luma-green text-white rounded-3xl p-6 flex items-center justify-between shadow-luma-sm">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-luma-sage">
              Achievements Unlocked
            </p>
            <p className="font-display text-4xl font-bold mt-1 tabular-nums">
              {rewards.unlockedCount} / {totalAchievements}
            </p>
            <p className="text-xs text-luma-blue mt-1">
              {rewards.unlockedCount === 0
                ? 'Complete your first activity to unlock First Adventure!'
                : 'Earned strictly from your real completed sessions'}
            </p>
          </div>
          <span className="w-14 h-14 rounded-2xl bg-white/15 flex items-center justify-center flex-shrink-0">
            <Trophy className="w-8 h-8 text-luma-yellow" />
          </span>
        </div>
      </div>

      {/* Encouraging Message Banner */}
      <div className="bg-luma-sage-soft border border-luma-sage rounded-3xl px-6 py-4 flex items-center gap-3.5">
        <span className="w-10 h-10 rounded-2xl bg-white text-luma-green flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-5 h-5" />
        </span>
        <p className="text-sm font-bold text-luma-navy">{rewards.encouragementMessage}</p>
      </div>

      {/* Reward Milestones */}
      {rewards.milestones && rewards.milestones.length > 0 && (
        <section aria-label="Reward milestones" className="space-y-3">
          <h2 className="font-display text-xl font-bold text-luma-navy">Star Milestones</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {rewards.milestones.map((m) => (
              <div
                key={m.id}
                className={`rounded-3xl p-5 border space-y-3 ${
                  m.reached
                    ? 'bg-luma-yellow-soft/75 border-luma-yellow shadow-luma-sm'
                    : 'bg-white border-luma-border'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-base font-bold text-luma-navy">
                    {m.title}
                  </span>
                  {m.reached ? (
                    <CheckCircle2 className="w-4 h-4 text-luma-green flex-shrink-0" />
                  ) : (
                    <Star className="w-4 h-4 text-luma-navy-soft flex-shrink-0" />
                  )}
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-luma-navy-muted tabular-nums">
                    <span>{m.reached ? 'Milestone Reached' : `${m.remainingStars} stars to go`}</span>
                    <span>
                      {Math.min(m.currentStars, m.starsRequired)} / {m.starsRequired}
                    </span>
                  </div>
                  <div className="h-2 bg-luma-cream rounded-full overflow-hidden border border-luma-border">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        m.reached ? 'bg-luma-green' : 'bg-luma-yellow'
                      }`}
                      style={{ width: `${m.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Unlocked Achievements */}
      <section aria-label="Unlocked achievements" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-luma-navy">
            Unlocked Achievements ({rewards.unlockedAchievements.length})
          </h2>
        </div>

        {rewards.unlockedAchievements.length === 0 ? (
          <div className="bg-white rounded-3xl border border-luma-border p-8 text-center space-y-3 shadow-luma-sm">
            <p className="text-sm font-semibold text-luma-navy-muted">
              No achievements unlocked yet—finish a quick activity to claim your first badge!
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onNavigateSection && onNavigateSection('games')}
            >
              Explore Activities
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {rewards.unlockedAchievements.map((badge) => {
              const unlockedDate = badge.unlockedAt
                ? new Date(badge.unlockedAt).toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric'
                  })
                : null;
              return (
                <div
                  key={badge.id}
                  className="bg-white border border-luma-border shadow-luma-card rounded-3xl p-6 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="w-11 h-11 rounded-2xl bg-luma-yellow text-luma-navy flex items-center justify-center">
                      <Trophy className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-extrabold px-3 py-1 rounded-full bg-luma-sage text-luma-green">
                      Unlocked
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-xl font-bold text-luma-navy">
                      {badge.title}
                    </h3>
                    <p className="text-xs text-luma-navy-muted mt-1 leading-relaxed">
                      {badge.description}
                    </p>
                    {unlockedDate && (
                      <p className="text-[11px] font-semibold text-luma-green mt-2">
                        Unlocked on {unlockedDate}
                      </p>
                    )}
                  </div>

                  <div className="h-2 bg-luma-cream rounded-full overflow-hidden border border-luma-border">
                    <div className="h-full rounded-full bg-luma-green w-full" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Locked / In-Progress Achievements */}
      {rewards.lockedAchievements.length > 0 && (
        <section aria-label="Locked achievements" className="space-y-3">
          <h2 className="font-display text-xl font-bold text-luma-navy">
            Next Achievements to Unlock ({rewards.lockedAchievements.length})
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {rewards.lockedAchievements.map((badge) => {
              const pct = Math.min(100, Math.round((badge.current / badge.target) * 100));
              return (
                <div
                  key={badge.id}
                  className="bg-luma-cream-warm border border-dashed border-luma-border rounded-3xl p-6 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="w-11 h-11 rounded-2xl bg-white text-luma-navy-soft border border-luma-border flex items-center justify-center">
                      <Lock className="w-4 h-4" />
                    </span>
                    <span className="text-[11px] font-extrabold px-3 py-1 rounded-full bg-white text-luma-navy-soft border border-luma-border">
                      Locked
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-xl font-bold text-luma-navy">
                      {badge.title}
                    </h3>
                    <p className="text-xs text-luma-navy-muted mt-1 leading-relaxed">
                      {badge.description}
                    </p>
                    <p className="text-[11px] font-bold text-luma-navy-soft mt-1.5">
                      Goal: {badge.unlockCondition}
                    </p>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-luma-navy-soft tabular-nums">
                      <span>Progress</span>
                      <span>
                        {badge.current} / {badge.target} {badge.unit}
                      </span>
                    </div>
                    <div className="h-2 bg-luma-cream rounded-full overflow-hidden border border-luma-border">
                      <div
                        className="h-full rounded-full transition-all duration-300 bg-luma-coral"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
