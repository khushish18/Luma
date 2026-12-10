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
    boxBg: 'bg-[#ECF6EC]',
    btnBg: 'bg-[#EFEAFE] group-hover:bg-[#E2D9FA] text-[#4C2F96]'
  },
  {
    id: 'quickTap',
    title: 'Quick Tap',
    category: 'Attention & Focus',
    filterGroup: 'attention',
    description: 'Spot and tap targets before they drift away.',
    boxBg: 'bg-[#EDF5FE]',
    btnBg: 'bg-[#EDF3FC] group-hover:bg-[#DCE9FA] text-[#2F4E8F]'
  },
  {
    id: 'memoryMatch',
    title: 'Memory Match',
    category: 'Memory',
    filterGroup: 'memory',
    description: 'Flip cards to reunite matching symbols.',
    boxBg: 'bg-[#FFF3E7]',
    btnBg: 'bg-[#FDF0E3] group-hover:bg-[#FAE2CA] text-[#7A4B1E]'
  },
  {
    id: 'patternSequence',
    title: 'Pattern Sequence',
    category: 'Memory',
    filterGroup: 'memory',
    description: 'Listen and repeat the pattern in order.',
    boxBg: 'bg-[#F3EEFD]',
    btnBg: 'bg-[#EFEAFE] group-hover:bg-[#E2D9FA] text-[#4C2F96]'
  },
  {
    id: 'goNoGo',
    title: 'Go / No-Go',
    category: 'Self-Control',
    filterGroup: 'control',
    description: 'Tap green signals quickly, and pause calmly on red.',
    boxBg: 'bg-[#EAF5ED]',
    btnBg: 'bg-[#E6F2EB] group-hover:bg-[#D5E9DD] text-[#23533C]'
  },
  {
    id: 'trailTracker',
    title: 'Trail Tracker',
    category: 'Attention & Focus',
    filterGroup: 'attention',
    description: 'Scan the studio field to find matching targets.',
    boxBg: 'bg-[#EFF5FE]',
    btnBg: 'bg-[#FCEFE4] group-hover:bg-[#F7E0CD] text-[#7A4B1E]'
  },
  {
    id: 'ruleSwitch',
    title: 'Rule Switch',
    category: 'Self-Control',
    filterGroup: 'control',
    description: 'Sort shapes and colors as the active rule changes.',
    boxBg: 'bg-[#ECF6EF]',
    btnBg: 'bg-[#EFEAFE] group-hover:bg-[#E2D9FA] text-[#4C2F96]'
  },
  {
    id: 'calmMaze',
    title: 'Calm Maze',
    category: 'Planning & Calm',
    filterGroup: 'planning',
    description: 'Trace a quiet path from start to starlight.',
    boxBg: 'bg-[#FFF8DF]',
    btnBg: 'bg-[#EDF3FC] group-hover:bg-[#DCE9FA] text-[#2F4E8F]'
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
          <span className="w-10 h-10 rounded-2xl bg-[#F2EEFD] border border-[#E6DFFA] text-[#4E388E] flex items-center justify-center flex-shrink-0 shadow-sm pr-highlight pr-border pr-text-accent">
            <Gamepad2 className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold text-[#1D1E42] tracking-tight leading-tight pr-text-main">
              Activity Library
            </h2>
            <p className="text-xs sm:text-sm text-[#4D5270] pr-text-muted">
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
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] ${
                  active
                    ? 'bg-gradient-to-r from-[#53359B] to-[#6340B5] text-white shadow-sm pr-btn-primary'
                    : 'bg-white text-[#3D4261] border border-[#E4DFF2] hover:border-[#53359B]/40 hover:text-[#1D1E42] pr-btn-secondary'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* White Rounded Game Cards with Top Pastel Illustration Panels & Pill Play Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-4">
        {visibleGames.map((game, idx) => {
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
              className="group text-left w-full luma-tile bg-white rounded-3xl border border-[#ECE8F5] shadow-[0_10px_28px_-14px_rgba(68,51,122,0.14)] p-3.5 flex flex-col justify-between gap-3.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] disabled:opacity-65 disabled:cursor-not-allowed pr-card pr-border"
            >
              <div className="space-y-3 w-full">
                {/* Pastel Illustration Window */}
                <div
                  className={`${game.boxBg} rounded-2xl h-32 flex items-center justify-center relative overflow-hidden ${
                    idx % 2 === 0 ? 'pr-game-box' : 'pr-game-box-alt'
                  }`}
                >
                  {isRecommended && (
                    <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 bg-[#FFD84D] text-[#1D1E42] text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-sm pr-btn-primary">
                      <Star className="w-3 h-3 fill-current" />
                      <span>Recommended</span>
                    </span>
                  )}
                  <Motif className="w-24 h-20 transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none" />
                </div>

                {/* Card Copy */}
                <div className="px-1 space-y-1">
                  <h3 className="font-display text-lg font-bold text-[#1D1E42] leading-snug pr-text-main">
                    {game.title}
                  </h3>
                  <p className="text-xs font-semibold text-[#5C607D] pr-text-muted">
                    {levelsLoading
                      ? 'Loading saved level...'
                      : lvl
                      ? `Level ${lvl} of 5`
                      : 'Level pending retry'}
                  </p>
                  <p className="text-xs sm:text-[13px] text-[#4D5270] leading-snug pt-0.5 pr-text-muted">
                    {game.description}
                  </p>
                </div>
              </div>

              {/* Rounded Full-Width Pill Play Button */}
              <span
                className={`w-full inline-flex items-center justify-center gap-1.5 font-bold text-sm py-2.5 rounded-full transition-colors ${game.btnBg} pr-game-play`}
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
