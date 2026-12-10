import React, { useState, useEffect } from 'react';
import { Calendar, Star, Flame } from 'lucide-react';

const ENERGY_OPTIONS = [
  { id: 'happy', emoji: '😊', bg: 'bg-luma-sage', label: 'Happy' },
  { id: 'neutral', emoji: '😐', bg: 'bg-luma-yellow-soft', label: 'Neutral' },
  { id: 'calm', emoji: '😌', bg: 'bg-luma-lavender', label: 'Calm' }
];

function getTodayStorageKey(uid = 'guest') {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `luma_energy_${uid}_${y}-${m}-${d}`;
}

export function DailyProgressStrip({
  uid = 'guest',
  todayDone = 0,
  dailyGoal = 3,
  starsEarned = 0,
  streakDays = 0,
  onOpenProgress,
  onOpenRewards
}) {
  const storageKey = getTodayStorageKey(uid);
  const readStoredEnergy = () => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey) || '' : '';
    } catch {
      return '';
    }
  };
  const [selectedEnergy, setSelectedEnergy] = useState(readStoredEnergy);

  useEffect(() => {
    setSelectedEnergy(readStoredEnergy());
  }, [storageKey]);

  const handleSelectEnergy = (id) => {
    setSelectedEnergy(id);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(storageKey, id);
      }
    } catch {
      // Ignore storage quota / privacy mode restrictions
    }
  };

  const pct = Math.min(100, Math.round((todayDone / dailyGoal) * 100));

  return (
    <section
      aria-label="Daily progress strip"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[1.15fr_0.95fr_0.95fr_1.65fr] gap-3.5"
    >
      {/* Card 1: Today's Goal */}
      <div className="bg-white border border-[#ECE8F5] rounded-2xl px-4 py-3.5 shadow-[0_6px_18px_-10px_rgba(68,51,122,0.12)] flex items-center gap-3.5 pr-card pr-border">
        <span className="w-10 h-10 rounded-xl bg-[#F2EEFD] text-[#55369E] flex items-center justify-center flex-shrink-0 pr-highlight pr-text-accent">
          <Calendar className="w-5 h-5" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold text-[#5C607D] pr-text-muted">Today&apos;s Goal</p>
          <p className="font-display text-base sm:text-lg font-bold text-[#1D1E42] tabular-nums leading-tight pr-text-main">
            {todayDone}/{dailyGoal} Missions
          </p>
          <div className="h-1.5 bg-[#EFEAFE] rounded-full overflow-hidden mt-1.5 pr-progress-track">
            <div
              className="h-full bg-[#6847B8] rounded-full transition-all duration-300 pr-progress-fill"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Card 2: Stars Earned */}
      <button
        type="button"
        onClick={onOpenRewards}
        className="text-left bg-[#FFF7DC] hover:bg-[#FFF3CC] border border-[#F4E4B4] rounded-2xl px-4 py-3.5 shadow-[0_6px_18px_-10px_rgba(68,51,122,0.1)] flex items-center gap-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] pr-highlight pr-border"
      >
        <span className="w-10 h-10 rounded-full bg-white text-[#1D1E42] flex items-center justify-center flex-shrink-0 shadow-sm pr-card pr-text-main">
          <Star className="w-5 h-5 fill-[#FFD84D] text-[#E3A91C]" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-[#5C607D] pr-text-muted">Stars Earned</p>
          <p className="font-display text-lg font-bold text-[#1D1E42] tabular-nums leading-tight pr-text-main">
            {starsEarned}
          </p>
        </div>
      </button>

      {/* Card 3: Streak */}
      <button
        type="button"
        onClick={onOpenProgress}
        className="text-left bg-[#FFF1E6] hover:bg-[#FFE8D6] border border-[#F6DAC4] rounded-2xl px-4 py-3.5 shadow-[0_6px_18px_-10px_rgba(68,51,122,0.1)] flex items-center gap-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] pr-surface pr-border"
      >
        <span className="w-10 h-10 rounded-full bg-white text-luma-coral flex items-center justify-center flex-shrink-0 shadow-sm pr-card pr-text-accent">
          <Flame className="w-5 h-5 fill-[#FFD84D] text-luma-coral" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-[#5C607D] pr-text-muted">Streak</p>
          <p className="font-display text-lg font-bold text-[#1D1E42] tabular-nums leading-tight pr-text-main">
            {streakDays} {streakDays === 1 ? 'day' : 'days'}
          </p>
        </div>
      </button>

      {/* Card 4: Energy Check-in */}
      <div className="bg-[#F5F1FD] border border-[#E6DFFA] rounded-2xl px-4 py-3 shadow-[0_6px_18px_-10px_rgba(68,51,122,0.1)] flex items-center justify-between gap-3 pr-surface pr-border">
        <p className="text-xs sm:text-sm font-bold text-[#1D1E42] leading-snug pr-text-main">
          How&apos;s your energy today?
        </p>

        <div className="flex items-center gap-2 flex-shrink-0">
          {ENERGY_OPTIONS.map((opt) => {
            const active = selectedEnergy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectEnergy(opt.id)}
                aria-label={`Feeling ${opt.label}`}
                aria-pressed={active}
                title={opt.label}
                className={`w-9 h-9 rounded-full ${opt.bg} flex items-center justify-center text-lg transition-transform motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] ${
                  active
                    ? 'ring-2 ring-[#53359B] scale-110 shadow-sm'
                    : 'opacity-85 hover:opacity-100 hover:scale-105'
                }`}
              >
                <span aria-hidden="true">{opt.emoji}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
