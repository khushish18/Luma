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
      className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center"
    >
      {/* Left Side (~56%) */}
      <div className="lg:col-span-7 space-y-4">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#5C607D] pr-text-muted">
          LUMA FOCUS STUDIO
        </p>

        <h1 className="font-display text-3xl sm:text-4xl xl:text-[2.75rem] font-bold text-[#1D1E42] leading-[1.1] tracking-tight pr-text-main">
          Ready for a little{' '}
          <span className="relative inline-block">
            adventure?
            {/* Playful pastel-yellow hand-drawn underline */}
            <svg
              viewBox="0 0 180 14"
              fill="none"
              aria-hidden="true"
              className="absolute -bottom-2 left-0 w-full h-3 pointer-events-none"
            >
              <path
                d="M3 10C48 3 128 2 177 8"
                stroke="#F7D469"
                strokeWidth="5"
                strokeLinecap="round"
                className="pr-brush-stroke"
              />
            </svg>
            {/* Three tiny yellow celebration sparks */}
            <svg
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="hidden sm:block absolute -top-4 -right-6 w-6 h-6 pointer-events-none"
            >
              <path d="M5 12L8 4M14 14L22 7M16 21L25 19" stroke="#F7D469" strokeWidth="2.8" strokeLinecap="round" className="pr-brush-stroke" />
            </svg>
          </span>
        </h1>

        <p className="text-sm sm:text-base text-[#4D5270] max-w-lg leading-relaxed pt-1 pr-text-muted">
          Fun, bite-sized activities to build focus, memory, self-control and calm — at your own pace.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onStartMission}
            disabled={levelsDisabled}
            className="luma-tile inline-flex items-center gap-2.5 bg-gradient-to-r from-[#53359B] to-[#6340B5] hover:from-[#472C88] hover:to-[#5636A3] text-white font-bold text-sm sm:text-base px-6 py-3 rounded-full shadow-[0_10px_22px_-8px_rgba(83,53,155,0.55)] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] pr-btn-primary"
          >
            <Play className="w-4 h-4 fill-[#F7D469] text-[#F7D469]" />
            <span>{levelsLoading ? 'Loading Levels...' : "Start Today's Mission"}</span>
          </button>

          <button
            type="button"
            onClick={onExploreWorld}
            className="inline-flex items-center gap-2 bg-white hover:bg-[#FAF8FE] text-[#1D1E42] font-bold text-sm sm:text-base px-5 py-3 rounded-full border border-[#DDD7EC] shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] pr-btn-secondary"
          >
            <Map className="w-4 h-4 text-[#4E388E] pr-text-accent" />
            <span>Explore My World</span>
          </button>
        </div>
      </div>

      {/* Right Side (~44%): Illustrated Learning Scene + Top-Right Floating "Next Up!" Card */}
      <div className="lg:col-span-5">
        <div className="relative rounded-[28px] overflow-hidden border border-[#EAE5F6] shadow-[0_16px_38px_-14px_rgba(68,51,122,0.16)] bg-[#F3EDFF] h-[215px] sm:h-[245px] pr-surface pr-border">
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
            className="group text-left absolute top-3 right-3 bg-white/95 hover:bg-white backdrop-blur-sm rounded-2xl border border-white/90 shadow-luma-float px-3 py-2 flex items-center gap-2.5 max-w-[220px] transition-colors cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] pr-card pr-border"
          >
            <span className="w-9 h-9 rounded-full bg-[#EFEAFE] text-[#55369E] flex items-center justify-center flex-shrink-0 pr-highlight pr-text-accent">
              <Target className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold text-[#1D1E42] leading-tight pr-text-main">
                Next Up!
              </p>
              <p className="text-xs font-bold text-[#1D1E42] truncate pr-text-main">
                {recommendedGame?.title || 'Focus Timer'}
              </p>
              <p className="text-[11px] font-semibold text-[#5C607D] pr-text-muted">
                {levelsLoading
                  ? 'Loading level...'
                  : recommendedLevel
                  ? `Level ${recommendedLevel}`
                  : 'Level unavailable'}
              </p>
            </div>
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-[#F5F2FC] group-hover:bg-[#ECE6FB] text-[#4E388E] flex items-center justify-center flex-shrink-0 transition-colors pr-highlight pr-text-accent"
            >
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
