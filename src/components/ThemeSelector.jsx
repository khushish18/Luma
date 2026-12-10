import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { Check, Sun, Flower2 } from 'lucide-react';

export function ThemeSelector({
  variant = 'switch',
  className = ''
}) {
  const { appearanceTheme, isPeachRose, setAppearanceTheme, themes } = useTheme();

  if (variant === 'grid') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 ${className}`}>
        {themes.map((theme) => {
          const active = appearanceTheme === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              aria-pressed={active}
              onClick={() => setAppearanceTheme(theme.id)}
              className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-colors ${
                active
                  ? 'border-luma-forest bg-luma-ivory font-semibold text-luma-ink pr-highlight pr-text-main'
                  : 'border-luma-border text-luma-ink-muted hover:bg-luma-ivory pr-text-muted'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  aria-hidden="true"
                  className="inline-flex items-center -space-x-1.5 flex-shrink-0"
                >
                  <span
                    className="w-4 h-4 rounded-full border"
                    style={{ backgroundColor: theme.previewBg, borderColor: theme.previewBorder }}
                  />
                  <span
                    className="w-4 h-4 rounded-full border border-white"
                    style={{ backgroundColor: theme.previewAccent }}
                  />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-luma-ink pr-text-main truncate">
                    {theme.label}
                  </span>
                  <span className="block text-[11px] text-luma-ink-soft pr-text-muted truncate">
                    {theme.description}
                  </span>
                </span>
              </span>
              {active && (
                <Check
                  className="w-4 h-4 text-luma-forest pr-text-accent flex-shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isPeachRose}
      aria-label={isPeachRose ? 'Switch to Light theme' : 'Switch to Peach & Rose theme'}
      title={isPeachRose ? 'Switch to Light theme' : 'Switch to Peach & Rose theme'}
      onClick={() => setAppearanceTheme(isPeachRose ? 'light' : 'peach-rose')}
      className={`relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
        isPeachRose
          ? 'bg-[#C77F83] border-[#B36B70] focus-visible:ring-[#914E53]'
          : 'bg-[#D6D3DE] border-[#C5C1D0] focus-visible:ring-[#53359B]'
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none inline-flex h-[22px] w-[22px] transform items-center justify-center rounded-full shadow-sm transition-transform duration-200 motion-reduce:transition-none ${
          isPeachRose
            ? 'translate-x-5 bg-[#FFF7F2] text-[#A65D62]'
            : 'translate-x-0 bg-white text-[#5B5668]'
        }`}
      >
        {isPeachRose ? (
          <Flower2 className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <Sun className="w-3.5 h-3.5" aria-hidden="true" />
        )}
      </span>
    </button>
  );
}
