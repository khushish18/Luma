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
      <div className="bg-white border border-luma-border rounded-2xl px-4 py-3.5 shadow-luma-sm flex items-center gap-3.5">
        <span className="w-10 h-10 rounded-xl bg-luma-sage-soft text-luma-green flex items-center justify-center flex-shrink-0">
          <Calendar className="w-5 h-5" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-bold text-luma-navy-soft">Today&apos;s Goal</p>
          <p className="font-display text-base sm:text-lg font-bold text-luma-navy tabular-nums leading-tight">
            {todayDone}/{dailyGoal} Missions
          </p>
          <div className="h-1.5 bg-luma-cream-warm rounded-full overflow-hidden mt-1.5">
            <div
              className="h-full bg-luma-green rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Card 2: Stars Earned */}
      <button
        type="button"
        onClick={onOpenRewards}
        className="text-left bg-luma-yellow-soft/80 hover:bg-luma-yellow-soft border border-luma-yellow/50 rounded-2xl px-4 py-3.5 shadow-luma-sm flex items-center gap-3.5 transition-colors"
      >
        <span className="w-10 h-10 rounded-xl bg-white/80 text-luma-navy flex items-center justify-center flex-shrink-0">
          <Star className="w-5 h-5 fill-luma-yellow text-amber-500" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-luma-navy-soft">Stars Earned</p>
          <p className="font-display text-lg font-bold text-luma-navy tabular-nums leading-tight">
            {starsEarned}
          </p>
        </div>
      </button>

      {/* Card 3: Streak */}
      <button
        type="button"
        onClick={onOpenProgress}
        className="text-left bg-luma-peach-soft/85 hover:bg-luma-peach-soft border border-luma-peach rounded-2xl px-4 py-3.5 shadow-luma-sm flex items-center gap-3.5 transition-colors"
      >
        <span className="w-10 h-10 rounded-xl bg-white/80 text-luma-coral flex items-center justify-center flex-shrink-0">
          <Flame className="w-5 h-5 fill-luma-yellow text-luma-coral" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-luma-navy-soft">Streak</p>
          <p className="font-display text-lg font-bold text-luma-navy tabular-nums leading-tight">
            {streakDays} {streakDays === 1 ? 'day' : 'days'}
          </p>
        </div>
      </button>

      {/* Card 4: Energy Check-in */}
      <div className="bg-luma-lavender-soft border border-luma-lavender rounded-2xl px-4 py-3 shadow-luma-sm flex items-center justify-between gap-3">
        <p className="text-xs sm:text-sm font-bold text-luma-navy leading-snug">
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
                className={`w-9 h-9 rounded-full ${opt.bg} flex items-center justify-center text-lg transition-transform ${
                  active
                    ? 'ring-2 ring-luma-navy scale-110 shadow-luma-sm'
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
