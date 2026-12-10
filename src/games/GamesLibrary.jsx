import React from 'react';
import { getGameMotifComponent } from '../components/cozy/CozyIllustrations';
import { Gamepad2, ArrowRight, Star } from 'lucide-react';

export const GAME_CATALOG = [
  {
    id: 'focusTimer',
    title: 'Focus Timer',
    category: 'Planning & Calm',
    filterGroup: 'planning',
    description: 'Follow a slow breathing circle with gentle focus check-ins.',
    boxBg: 'bg-luma-sage-soft',
    btnBg: 'bg-luma-sage hover:bg-sage-200 text-luma-green'
  },
  {
    id: 'quickTap',
    title: 'Quick Tap',
    category: 'Attention & Focus',
    filterGroup: 'attention',
    description: 'Spot and tap targets before they drift away.',
    boxBg: 'bg-luma-lavender-soft',
    btnBg: 'bg-luma-lavender hover:bg-lavender-200 text-luma-navy'
  },
  {
    id: 'memoryMatch',
    title: 'Memory Match',
    category: 'Memory',
    filterGroup: 'memory',
    description: 'Flip cards to reunite matching symbols.',
    boxBg: 'bg-luma-peach-soft',
    btnBg: 'bg-luma-peach hover:bg-luma-peach text-luma-navy'
  },
  {
    id: 'patternSequence',
    title: 'Pattern Sequence',
    category: 'Memory',
    filterGroup: 'memory',
    description: 'Listen and repeat the pattern in order.',
    boxBg: 'bg-luma-blue-soft',
    btnBg: 'bg-luma-blue hover:bg-skycalm-200 text-luma-navy'
  },
  {
    id: 'goNoGo',
    title: 'Go / No-Go',
    category: 'Self-Control',
    filterGroup: 'control',
    description: 'Tap green signals quickly, and pause calmly on red.',
    boxBg: 'bg-luma-sage-soft',
    btnBg: 'bg-luma-sage hover:bg-sage-200 text-luma-green'
  },
  {
    id: 'trailTracker',
    title: 'Trail Tracker',
    category: 'Attention & Focus',
    filterGroup: 'attention',
    description: 'Scan the studio field to find matching targets.',
    boxBg: 'bg-luma-blue-soft',
    btnBg: 'bg-luma-blue hover:bg-skycalm-200 text-luma-navy'
  },
  {
    id: 'ruleSwitch',
    title: 'Rule Switch',
    category: 'Self-Control',
    filterGroup: 'control',
    description: 'Sort shapes and colors as the active rule changes.',
    boxBg: 'bg-luma-lavender-soft',
    btnBg: 'bg-luma-lavender hover:bg-lavender-200 text-luma-navy'
  },
  {
    id: 'calmMaze',
    title: 'Calm Maze',
    category: 'Planning & Calm',
    filterGroup: 'planning',
    description: 'Trace a quiet path from start to starlight.',
    boxBg: 'bg-luma-yellow-soft',
    btnBg: 'bg-luma-yellow/55 hover:bg-luma-yellow/80 text-luma-navy'
  }
];

export const ACTIVITY_CATEGORIES = [
  { id: 'all', label: 'All Activities (8)' },
  { id: 'attention', label: 'Attention & Focus' },
  { id: 'control', label: 'Self-Control' },
  { id: 'memory', label: 'Memory' },
  { id: 'planning', label: 'Planning & Calm' }
];

export function GamesLibrary({
  onSelectGame,
  getGameLevel,
  progress,
  selectedCategory = 'all',
  onSelectCategory,
  levelsLoading = false,
  levelsDisabled = false
}) {
  const playedIds = new Set(progress?.playedGameIds || []);
  const lastPlayedId = progress?.recentSessions?.[0]?.gameId;
  const recommendedGame =
    GAME_CATALOG.find((g) => !playedIds.has(g.id)) ||
    GAME_CATALOG.find((g) => g.id !== lastPlayedId) ||
    GAME_CATALOG[0];

  const visibleGames =
    selectedCategory === 'all'
      ? GAME_CATALOG
      : GAME_CATALOG.filter((g) => g.filterGroup === selectedCategory);

  return (
    <section id="activity-library" aria-label="Activity library" className="space-y-5 scroll-mt-20">
      {/* Header Row: Title Left + Filter Pills Right */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-2xl bg-white border border-luma-border text-luma-navy flex items-center justify-center flex-shrink-0 shadow-luma-sm">
            <Gamepad2 className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold text-luma-navy tracking-tight leading-tight">
              Activity Library
            </h2>
            <p className="text-xs sm:text-sm text-luma-navy-muted">
              Play, learn and grow with activities that adapt to you.
            </p>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="Filter activities">
          {ACTIVITY_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectCategory && onSelectCategory(cat.id)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition-colors ${
                  active
                    ? 'bg-luma-green text-white shadow-luma-sm'
                    : 'bg-white text-luma-navy-muted border border-luma-border hover:border-luma-navy/35 hover:text-luma-navy'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* White Rounded Game Cards with Top Pastel Illustration Panels & Pastel Play Pills */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {visibleGames.map((game) => {
          const Motif = getGameMotifComponent(game.id);
          const rawLvl = getGameLevel(game.id);
          const lvl = rawLvl ?? null;
          const isRecommended = game.id === recommendedGame.id;

          return (
            <button
              key={game.id}
              type="button"
              disabled={levelsDisabled}
              onClick={() => onSelectGame(game.id)}
              aria-label={
                lvl ? `Play ${game.title} (Level ${lvl} of 5)` : `Play ${game.title}`
              }
              className="group text-left w-full luma-tile bg-white rounded-3xl border border-luma-border shadow-luma-card p-3.5 flex flex-col justify-between gap-3.5 cursor-pointer focus-visible:ring-2 focus-visible:ring-luma-green disabled:opacity-65 disabled:cursor-not-allowed"
            >
              <div className="space-y-3 w-full">
                {/* Pastel Illustration Window */}
                <div
                  className={`${game.boxBg} rounded-2xl h-32 flex items-center justify-center relative overflow-hidden`}
                >
                  {isRecommended && (
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 bg-luma-yellow text-luma-navy text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-luma-sm">
                      <Star className="w-3 h-3 fill-luma-navy" />
                      <span>Recommended</span>
                    </span>
                  )}
                  <Motif className="w-24 h-20 transition-transform duration-300 group-hover:scale-105" />
                </div>

                {/* Card Copy */}
                <div className="px-1 space-y-1">
                  <h3 className="font-display text-lg font-bold text-luma-navy leading-snug">
                    {game.title}
                  </h3>
                  <p className="text-xs font-semibold text-luma-navy-soft">
                    {levelsLoading
                      ? 'Loading saved level...'
                      : lvl
                      ? `Level ${lvl} of 5`
                      : 'Level pending retry'}
                  </p>
                  <p className="text-xs sm:text-[13px] text-luma-navy-muted leading-snug pt-0.5">
                    {game.description}
                  </p>
                </div>
              </div>

              {/* Pastel Full-Width Play Pill */}
              <span
                className={`w-full inline-flex items-center justify-center gap-1.5 font-bold text-sm py-2.5 rounded-2xl transition-colors ${game.btnBg}`}
              >
                <span>{levelsLoading ? 'Loading...' : 'Play'}</span>
                <ArrowRight className="w-4 h-4" />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
