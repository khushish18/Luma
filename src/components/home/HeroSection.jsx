import React, { useState } from 'react';
import { LumaHeroIllustration } from '../cozy/CozyIllustrations';
import { Play, Map, ArrowRight, Target } from 'lucide-react';

export function HeroSection({
  recommendedGame,
  recommendedLevel = 1,
  onStartMission,
  onExploreWorld,
  levelsLoading = false,
  levelsDisabled = false
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <section
      aria-label="Welcome hero"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center"
    >
      {/* Left Side (~56%) */}
      <div className="lg:col-span-7 space-y-4">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-luma-navy-soft">
          LUMA FOCUS STUDIO
        </p>

        <h1 className="font-display text-3xl sm:text-4xl xl:text-[2.75rem] font-bold text-luma-navy leading-[1.1] tracking-tight">
          Ready for a little{' '}
          <span className="relative inline-block">
            adventure?
            {/* Playful yellow hand-drawn underline */}
            <svg
              viewBox="0 0 180 14"
              fill="none"
              aria-hidden="true"
              className="absolute -bottom-2 left-0 w-full h-3 pointer-events-none"
            >
              <path
                d="M3 10C48 3 128 2 177 8"
                stroke="#FFD84D"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </svg>
            {/* Three tiny yellow celebration sparks */}
            <svg
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="hidden sm:block absolute -top-4 -right-6 w-6 h-6 pointer-events-none"
            >
              <path d="M5 12L8 4M14 14L22 7M16 21L25 19" stroke="#FFD84D" strokeWidth="2.8" strokeLinecap="round" />
            </svg>
          </span>
        </h1>

        <p className="text-sm sm:text-base text-luma-navy-muted max-w-lg leading-relaxed pt-1">
          Fun, bite-sized activities to build focus, memory, self-control and calm — at your own pace.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onStartMission}
            disabled={levelsDisabled}
            className="luma-tile inline-flex items-center gap-2.5 bg-luma-green hover:bg-luma-green-hover text-white font-bold text-sm sm:text-base px-6 py-3 rounded-2xl shadow-luma-sm disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Play className="w-4 h-4 fill-luma-yellow text-luma-yellow" />
            <span>{levelsLoading ? 'Loading Levels...' : "Start Today's Mission"}</span>
          </button>

          <button
            type="button"
            onClick={onExploreWorld}
            className="inline-flex items-center gap-2 bg-white hover:bg-luma-cream-warm text-luma-navy font-bold text-sm sm:text-base px-5 py-3 rounded-2xl border border-luma-border shadow-luma-sm transition-colors"
          >
            <Map className="w-4 h-4 text-luma-green" />
            <span>Explore My World</span>
          </button>
        </div>
      </div>

      {/* Right Side (~44%): Illustrated Learning Scene + Top-Right Floating "Next Up!" Card */}
      <div className="lg:col-span-5">
        <div className="relative rounded-3xl overflow-hidden border border-luma-border shadow-luma-card bg-luma-peach-soft h-[215px] sm:h-[245px]">
          {!imgFailed ? (
            <img
              src="/images/luma-hero-desk-optimized.jpg"
              alt="Smiling child wearing headphones at a sunlit wooden learning desk"
              width={880}
              height={590}
              decoding="async"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-[center_30%]"
            />
          ) : (
            <LumaHeroIllustration className="w-full h-full object-cover" />
          )}

          {/* Floating "Next Up!" Card at Top-Right */}
          <button
            type="button"
            onClick={onStartMission}
            disabled={levelsDisabled}
            aria-label={`Play ${recommendedGame?.title || 'recommended game'}`}
            className="group text-left absolute top-3 right-3 bg-white/95 hover:bg-white backdrop-blur-sm rounded-2xl border border-white shadow-luma-float px-3 py-2 flex items-center gap-2.5 max-w-[210px] transition-colors cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
          >
            <span className="w-9 h-9 rounded-full bg-luma-lavender text-lavender-500 flex items-center justify-center flex-shrink-0">
              <Target className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold text-luma-navy leading-tight">
                Next Up!
              </p>
              <p className="text-xs font-bold text-luma-navy truncate">
                {recommendedGame?.title || 'Focus Timer'}
              </p>
              <p className="text-[11px] font-semibold text-luma-navy-soft">
                {levelsLoading
                  ? 'Loading level...'
                  : recommendedLevel
                  ? `Level ${recommendedLevel}`
                  : 'Level unavailable'}
              </p>
            </div>
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-luma-cream group-hover:bg-luma-sage text-luma-navy-muted group-hover:text-luma-green flex items-center justify-center flex-shrink-0 transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
