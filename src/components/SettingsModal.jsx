import React, { useRef } from 'react';
import { useAccessibility } from '../context/AccessibilityContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useModalFocusTrap } from '../hooks/useModalFocusTrap';
import { Button } from './Button';
import { ThemeSelector } from './ThemeSelector';
import {
  X,
  Volume2,
  Type,
  Palette,
  Camera,
  ShieldCheck,
  Sparkles,
  Contrast,
  RotateCcw,
  VideoOff
} from 'lucide-react';

export function SettingsModal({
  isOpen,
  onClose,
  onOpenConsent,
  isCameraActive = false,
  onStopCamera
}) {
  const {
    reducedMotion,
    setReducedMotion,
    fontSize,
    setFontSize,
    soundEnabled,
    setSoundEnabled,
    volume,
    setVolume,
    calmTheme,
    setCalmTheme,
    visualStimulation,
    setVisualStimulation,
    highContrast,
    setHighContrast,
    resetPreferences
  } = useAccessibility();
  const { setAppearanceTheme } = useTheme();

  const authContext = useAuth();
  const isDemoMode = authContext?.isDemoMode ?? true;
  const dialogRef = useRef(null);

  useModalFocusTrap({
    isOpen,
    dialogRef,
    onEscape: onClose
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-luma-ink/40 backdrop-blur-sm">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="bg-white rounded-2xl max-w-lg w-full p-6 border border-luma-border shadow-luma-editorial overflow-hidden flex flex-col max-h-[90vh] focus:outline-none"
        role="dialog"
        aria-labelledby="settings-title"
        aria-modal="true"
      >
        <div className="flex items-center justify-between pb-4 border-b border-luma-border">
          <div>
            <h2 id="settings-title" className="font-display text-xl font-semibold text-luma-ink">
              Sensory, Accessibility &amp; Privacy
            </h2>
            <p className="text-xs text-luma-ink-soft mt-0.5">
              Customize audio, motion, visual calm, contrast, and privacy settings
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 text-luma-ink-soft hover:text-luma-ink hover:bg-luma-ivory rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-5 space-y-5 overflow-y-auto pr-1">
          {/* Audio Effects & Volume */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm font-semibold text-luma-ink flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-luma-forest" aria-hidden="true" />
                  <span>Gentle Sound Effects</span>
                </span>
                <p className="text-xs text-luma-ink-soft">
                  Soft chimes and taps (Luma uses no background music)
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={soundEnabled}
                onClick={() => setSoundEnabled(!soundEnabled)}
                aria-label="Toggle gentle sound effects"
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  soundEnabled ? 'bg-luma-forest' : 'bg-luma-border'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    soundEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
            {soundEnabled && (
              <div className="flex items-center gap-4 pl-6">
                <span className="text-xs text-luma-ink-soft">Soft</span>
                <input
                  type="range"
                  aria-label="Sound effects volume"
                  min="0.1"
                  max="0.8"
                  step="0.05"
                  value={volume}
                  onChange={(e) => setVolume(parseFloat(e.target.value))}
                  className="w-full accent-luma-forest h-1.5 bg-luma-ivory-deep rounded-lg cursor-pointer"
                />
                <span className="text-xs text-luma-ink-soft">Clear</span>
              </div>
            )}
          </div>

          {/* Reduced Motion */}
          <div className="flex items-center justify-between pt-4 border-t border-luma-border/70">
            <div>
              <p className="text-sm font-semibold text-luma-ink">Reduced Motion</p>
              <p className="text-xs text-luma-ink-soft">Minimizes animations and transitions</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              onClick={() => setReducedMotion(!reducedMotion)}
              aria-label="Toggle reduced motion"
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                reducedMotion ? 'bg-luma-forest' : 'bg-luma-border'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  reducedMotion ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Visual Stimulation Level */}
          <div className="space-y-2 pt-4 border-t border-luma-border/70">
            <span className="text-sm font-semibold text-luma-ink flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-luma-forest" aria-hidden="true" />
              <span>Visual Stimulation</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'standard', label: 'Standard Playful' },
                { id: 'calm', label: 'Calm & Simplified' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={visualStimulation === opt.id}
                  onClick={() => setVisualStimulation(opt.id)}
                  className={`py-2 px-3 text-xs sm:text-sm rounded-xl font-medium border text-center transition-colors ${
                    visualStimulation === opt.id
                      ? 'border-luma-forest bg-luma-forest text-white'
                      : 'border-luma-border text-luma-ink-muted hover:bg-luma-ivory'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* High-Contrast Mode */}
          <div className="flex items-center justify-between pt-4 border-t border-luma-border/70">
            <div>
              <p className="text-sm font-semibold text-luma-ink flex items-center gap-2">
                <Contrast className="w-4 h-4 text-luma-forest" aria-hidden="true" />
                <span>High-Contrast Mode</span>
              </p>
              <p className="text-xs text-luma-ink-soft">Stronger borders, text contrast, and focus rings</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={highContrast}
              onClick={() => setHighContrast(!highContrast)}
              aria-label="Toggle high contrast mode"
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                highContrast ? 'bg-luma-forest' : 'bg-luma-border'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  highContrast ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Font Size */}
          <div className="space-y-2 pt-4 border-t border-luma-border/70">
            <span className="text-sm font-semibold text-luma-ink flex items-center gap-2">
              <Type className="w-4 h-4 text-luma-forest" aria-hidden="true" />
              <span>Font Size</span>
            </span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'normal', label: 'Default' },
                { id: 'large', label: 'Large' },
                { id: 'xl', label: 'Extra Large' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={fontSize === opt.id}
                  onClick={() => setFontSize(opt.id)}
                  className={`py-2 px-3 text-xs sm:text-sm rounded-xl font-medium border text-center transition-colors ${
                    fontSize === opt.id
                      ? 'border-luma-forest bg-luma-forest text-white'
                      : 'border-luma-border text-luma-ink-muted hover:bg-luma-ivory'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Appearance Theme */}
          <div className="space-y-2 pt-4 border-t border-luma-border/70">
            <span className="text-sm font-semibold text-luma-ink flex items-center gap-2">
              <Palette className="w-4 h-4 text-luma-forest" aria-hidden="true" />
              <span>Appearance Theme</span>
            </span>
            <ThemeSelector variant="grid" />
          </div>

          {/* Atmosphere Accent */}
          <div className="space-y-2 pt-4 border-t border-luma-border/70">
            <span className="text-sm font-semibold text-luma-ink flex items-center gap-2">
              <Palette className="w-4 h-4 text-luma-forest" aria-hidden="true" />
              <span>Atmosphere Accent</span>
            </span>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'sage', label: 'Sage', color: 'bg-luma-sage' },
                { id: 'lavender', label: 'Lavender', color: 'bg-luma-lavender' },
                { id: 'sky', label: 'Soft Sky', color: 'bg-luma-blue' }
              ].map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  aria-pressed={calmTheme === theme.id}
                  onClick={() => setCalmTheme(theme.id)}
                  className={`py-2 px-3 text-xs rounded-xl font-medium border flex items-center gap-2 transition-colors ${
                    calmTheme === theme.id
                      ? 'border-luma-ink bg-luma-ivory font-semibold text-luma-ink'
                      : 'border-luma-border text-luma-ink-muted hover:bg-luma-ivory'
                  }`}
                >
                  <span className={`w-3 h-3 rounded-full border border-luma-border ${theme.color}`} />
                  {theme.label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Webcam Controls */}
          <div className="p-4 bg-luma-ivory rounded-xl border border-luma-border space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-luma-ink-muted" aria-hidden="true" />
                <span className="text-xs font-semibold text-luma-ink">
                  Optional Camera Presence
                </span>
              </div>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  isCameraActive
                    ? 'bg-luma-peach text-luma-coral'
                    : 'bg-luma-sage-soft text-luma-forest'
                }`}
              >
                {isCameraActive ? 'Active' : 'Off by Default'}
              </span>
            </div>
            <p className="text-[11px] text-luma-ink-muted leading-relaxed">
              Stays off unless you turn it on. Never records, saves, or uploads video or photos.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {isCameraActive && onStopCamera && (
                <button
                  type="button"
                  onClick={onStopCamera}
                  className="text-xs font-bold text-white bg-luma-coral hover:bg-luma-coral-hover px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5"
                >
                  <VideoOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Stop Camera</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenConsent();
                }}
                className="text-xs text-luma-forest hover:underline font-semibold inline-flex items-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Review Camera Consent &amp; Details</span>
              </button>
            </div>
          </div>

          {/* Child & Caregiver Privacy Guide */}
          <div className="p-4 bg-luma-blue-soft rounded-xl border border-luma-blue space-y-1.5">
            <h3 className="text-xs font-bold text-luma-forest">
              How Your Privacy Works in Luma
            </h3>
            <ul className="text-[11px] text-luma-ink leading-relaxed list-disc pl-4 space-y-1">
              <li>
                <strong>What we save:</strong> Game scores, accuracy, difficulty level, and your sensory preferences—so games adjust gently to you and track stars.
              </li>
              <li>
                <strong>Where it lives:</strong>{' '}
                {isDemoMode
                  ? 'Currently saved locally in this browser (Demo Mode).'
                  : 'Saved to your private account in Firebase so you and your caregiver can view progress.'}
              </li>
              <li>
                <strong>Camera choice:</strong> Camera presence is optional, off by default, and never stores or uploads video or faces.
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-4 border-t border-luma-border flex items-center justify-between gap-3">
          <Button
            type="button"
            onClick={() => {
              resetPreferences();
              setAppearanceTheme('light');
            }}
            variant="ghost"
            size="sm"
            icon={RotateCcw}
          >
            Restore Defaults
          </Button>
          <Button type="button" onClick={onClose} variant="primary" size="md">
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
