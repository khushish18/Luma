import React, { useEffect, useRef, useState } from 'react';
import { Button } from './Button';
import { NON_REACTION_TIME_GAMES } from '../engine/metrics';
import {
  Trophy,
  Zap,
  Target,
  RotateCcw,
  Home,
  CheckCircle2,
  Clock,
  Star,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';

export function SessionSummaryModal({
  isOpen,
  summary,
  levelChange,
  saveStatus = 'saved',
  saveError = '',
  levelSyncWarning = '',
  isOutboxQueued = false,
  isRetrying = false,
  retrySucceeded = false,
  onRetrySave = null,
  onPlayAgain,
  onReturnHome
}) {
  const [pendingDiscardAction, setPendingDiscardAction] = useState(null); // null | 'home' | 'playAgain'
  const dialogRef = useRef(null);
  const confirmationRef = useRef(null);
  const homeButtonRef = useRef(null);
  const previousFocusRef = useRef(null);
  const wasOpenRef = useRef(false);
  const prevSaveStatusRef = useRef(saveStatus);

  // Move focus into dialog on open and restore focus to prior trigger on close
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      setPendingDiscardAction(null);
      previousFocusRef.current =
        typeof document !== 'undefined' ? document.activeElement : null;
      if (dialogRef.current && typeof dialogRef.current.focus === 'function') {
        dialogRef.current.focus();
      }
    } else if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      setPendingDiscardAction(null);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && typeof prev.focus === 'function' && prev.isConnected !== false) {
        prev.focus();
      }
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        const prev = previousFocusRef.current;
        previousFocusRef.current = null;
        if (prev && typeof prev.focus === 'function' && prev.isConnected !== false) {
          prev.focus();
        }
      }
    };
  }, []);

  // Move focus cleanly when Retry Save succeeds and unmounts the Retry button
  useEffect(() => {
    if (
      isOpen &&
      prevSaveStatusRef.current === 'failed' &&
      saveStatus === 'saved'
    ) {
      setPendingDiscardAction(null);
      if (retrySucceeded) {
        if (confirmationRef.current && typeof confirmationRef.current.focus === 'function') {
          confirmationRef.current.focus();
        } else if (homeButtonRef.current && typeof homeButtonRef.current.focus === 'function') {
          homeButtonRef.current.focus();
        }
      }
    }
    prevSaveStatusRef.current = saveStatus;
  }, [isOpen, saveStatus, retrySucceeded]);

  // Trap Tab focus inside modal and handle Escape safely
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const getFocusableElements = () => {
      if (!dialogRef.current || typeof dialogRef.current.querySelectorAll !== 'function') {
        return [];
      }
      return Array.from(
        dialogRef.current.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true');
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (saveStatus === 'failed') {
          setPendingDiscardAction((curr) => (curr ? null : 'home'));
        } else if (onReturnHome) {
          onReturnHome();
        }
        return;
      }

      if (e.key === 'Tab') {
        const focusables = getFocusableElements();
        if (focusables.length === 0) {
          e.preventDefault();
          if (dialogRef.current && typeof dialogRef.current.focus === 'function') {
            dialogRef.current.focus();
          }
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = typeof document !== 'undefined' ? document.activeElement : null;

        if (
          dialogRef.current &&
          typeof dialogRef.current.contains === 'function' &&
          !dialogRef.current.contains(active)
        ) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }

        if (e.shiftKey && (active === first || active === dialogRef.current)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saveStatus, onReturnHome]);

  if (!isOpen || !summary) return null;

  const {
    gameId,
    gameTitle,
    headline,
    score = 0,
    starsEarned = null,
    accuracy,
    correctResponses = 0,
    incorrectResponses = 0,
    averageReactionTime = null,
    avgReactionTimeMs = 0,
    currentLevel,
    nextRecommendedLevel,
    level,
    duration,
    durationSeconds,
    observations = [],
    recommendedNextActivity
  } = summary;

  const displayLevel = currentLevel ?? level ?? 1;
  const displayNextLevel = nextRecommendedLevel ?? displayLevel;
  const displayRt = NON_REACTION_TIME_GAMES.has(gameId)
    ? null
    : averageReactionTime ?? (avgReactionTimeMs > 0 ? avgReactionTimeMs : null);
  const displayDuration = duration ?? durationSeconds ?? 0;

  const handleHomeAction = () => {
    if (saveStatus === 'failed') {
      setPendingDiscardAction('home');
      return;
    }
    onReturnHome?.();
  };

  const handlePlayAgainAction = () => {
    if (saveStatus === 'failed') {
      setPendingDiscardAction('playAgain');
      return;
    }
    onPlayAgain?.();
  };

  const handleConfirmDiscard = () => {
    const target = pendingDiscardAction;
    setPendingDiscardAction(null);
    if (target === 'playAgain') {
      onPlayAgain?.();
    } else {
      onReturnHome?.();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-luma-ink/40 backdrop-blur-sm">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 border border-luma-border shadow-luma-editorial overflow-hidden flex flex-col max-h-[92vh] focus:outline-none"
        role="dialog"
        aria-labelledby="session-summary-title"
        aria-modal="true"
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-luma-border">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-luma-forest">
              {gameTitle} · Level {displayLevel}
            </p>
            <h2 id="session-summary-title" className="font-display text-2xl font-semibold text-luma-ink mt-1">
              {headline}
            </h2>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {saveStatus === 'saved' && starsEarned > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-luma-yellow-soft border border-luma-yellow text-xs font-extrabold text-luma-navy tabular-nums">
                <Star className="w-3.5 h-3.5 fill-luma-yellow text-luma-navy" />
                <span>+{starsEarned}</span>
              </span>
            )}
            {saveStatus === 'failed' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-luma-peach-soft border border-luma-coral/40 text-xs font-extrabold text-luma-navy">
                Not Saved Yet
              </span>
            )}
            <div className="w-11 h-11 rounded-xl bg-luma-butter-soft border border-luma-butter text-luma-ink flex items-center justify-center">
              <Trophy className="w-5 h-5" />
            </div>
          </div>
        </div>

        {saveStatus === 'failed' && !pendingDiscardAction && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-xl bg-luma-peach-soft border border-luma-coral/50 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-luma-coral flex-shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-xs text-luma-navy">
                <p className="font-bold">Session Not Saved Yet</p>
                <p className="text-luma-navy-muted leading-relaxed">
                  {saveError ||
                    'This session has not synced to your account yet. Your results are safe here—check your connection and tap Retry Save.'}
                </p>
                {isOutboxQueued && (
                  <p className="text-luma-navy-muted leading-relaxed">
                    Queued locally for your account so you can retry syncing even after a reload.
                  </p>
                )}
              </div>
            </div>
            {onRetrySave && (
              <Button
                type="button"
                onClick={onRetrySave}
                variant="primary"
                size="sm"
                icon={RefreshCw}
                disabled={isRetrying}
                className="w-full"
              >
                {isRetrying ? 'Saving...' : 'Retry Save'}
              </Button>
            )}
          </div>
        )}

        {saveStatus === 'failed' && pendingDiscardAction && (
          <div
            role="alertdialog"
            aria-labelledby="discard-session-title"
            className="mt-4 p-4 rounded-xl bg-luma-peach-soft border border-luma-coral space-y-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-luma-coral flex-shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-xs text-luma-navy">
                <p id="discard-session-title" className="font-bold">
                  Leave Without Saving?
                </p>
                <p className="text-luma-navy-muted leading-relaxed">
                  {isOutboxQueued
                    ? 'This session has not synced to your account yet. A pending copy is queued on this device, and stars will count once it finishes syncing.'
                    : 'This session has not synced to your account yet. Leaving now may lose this completed session and its stars.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onRetrySave && (
                <Button
                  type="button"
                  onClick={onRetrySave}
                  variant="primary"
                  size="sm"
                  icon={RefreshCw}
                  disabled={isRetrying}
                >
                  {isRetrying ? 'Saving...' : 'Retry Save'}
                </Button>
              )}
              <Button
                type="button"
                onClick={handleConfirmDiscard}
                variant="secondary"
                size="sm"
              >
                Discard &amp; Continue
              </Button>
              <Button
                type="button"
                onClick={() => setPendingDiscardAction(null)}
                variant="ghost"
                size="sm"
              >
                Stay Here
              </Button>
            </div>
          </div>
        )}

        {saveStatus === 'saved' && retrySucceeded && (
          <div
            ref={confirmationRef}
            tabIndex={-1}
            role="status"
            aria-live="polite"
            className="mt-4 p-3 rounded-xl bg-luma-sage-soft border border-luma-sage flex items-center gap-2 text-xs font-semibold text-luma-forest focus:outline-none focus:ring-2 focus:ring-luma-forest"
          >
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
            <span>Session saved! Your stars and progress are now synced.</span>
          </div>
        )}

        {saveStatus === 'saved' && levelSyncWarning && (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 p-2.5 rounded-xl bg-luma-butter-soft border border-luma-butter text-xs font-medium text-luma-ink"
          >
            {levelSyncWarning}
          </div>
        )}

        {levelChange && (
          <div
            className={`my-4 px-4 py-2.5 rounded-xl flex items-center justify-between text-xs font-semibold border ${
              levelChange === 'increased'
                ? 'bg-luma-sage-soft border-luma-sage text-luma-forest'
                : levelChange === 'decreased'
                ? 'bg-luma-blue-soft border-luma-blue text-luma-ink'
                : 'bg-luma-ivory border-luma-border text-luma-ink-muted'
            }`}
          >
            <span>
              {saveStatus === 'failed'
                ? 'Adaptive Pace (Pending Save)'
                : levelChange === 'increased'
                ? 'Adaptive Pace: Next Level Increased'
                : levelChange === 'decreased'
                ? 'Adaptive Pace: Gentle Step Down'
                : 'Adaptive Pace: Level Maintained'}
            </span>
            <span className="tabular-nums">
              Level {displayLevel} → Next: Level {displayNextLevel}
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-5">
          <div className="bg-luma-ivory p-3 rounded-xl border border-luma-border text-center">
            <div className="flex items-center justify-center gap-1 text-luma-forest mb-0.5">
              <Trophy className="w-3.5 h-3.5" />
              <span className="text-xs font-semibold">Score</span>
            </div>
            <div className="text-lg font-semibold text-luma-ink tabular-nums">{score}</div>
          </div>

          <div className="bg-luma-ivory p-3 rounded-xl border border-luma-border text-center">
            <div className="flex items-center justify-center gap-1 text-luma-forest mb-0.5">
              <Target className="w-3.5 h-3.5" />
              <span className="text-xs font-semibold">Accuracy</span>
            </div>
            <div className="text-lg font-semibold text-luma-ink tabular-nums">{accuracy}%</div>
          </div>

          <div className="bg-luma-ivory p-3 rounded-xl border border-luma-border text-center">
            <div className="flex items-center justify-center gap-1 text-luma-forest mb-0.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="text-xs font-semibold">Responses</span>
            </div>
            <div className="text-lg font-semibold text-luma-ink tabular-nums">
              {correctResponses} / {incorrectResponses}
            </div>
          </div>

          <div className="bg-luma-ivory p-3 rounded-xl border border-luma-border text-center">
            <div className="flex items-center justify-center gap-1 text-luma-coral mb-0.5">
              <Zap className="w-3.5 h-3.5" />
              <span className="text-xs font-semibold">Reaction</span>
            </div>
            <div
              className={`font-semibold text-luma-ink tabular-nums ${
                displayRt !== null ? 'text-lg' : 'text-xs sm:text-sm py-1 text-luma-ink-muted'
              }`}
            >
              {displayRt !== null ? `${displayRt}ms` : 'Not measured'}
            </div>
          </div>

          <div className="bg-luma-ivory p-3 rounded-xl border border-luma-border text-center">
            <div className="flex items-center justify-center gap-1 text-luma-ink-muted mb-0.5">
              <Clock className="w-3.5 h-3.5" />
              <span className="text-xs font-semibold">Duration</span>
            </div>
            <div className="text-lg font-semibold text-luma-ink tabular-nums">
              {displayDuration}s
            </div>
          </div>

          <div className="bg-luma-ivory p-3 rounded-xl border border-luma-border text-center">
            <div className="flex items-center justify-center gap-1 text-luma-forest mb-0.5">
              <span className="text-xs font-semibold">Next Level</span>
            </div>
            <div className="text-lg font-semibold text-luma-ink tabular-nums">
              Level {displayNextLevel}
            </div>
          </div>
        </div>

        <div className="bg-luma-ivory p-4 rounded-xl border border-luma-border mb-6 space-y-2 overflow-y-auto max-h-36">
          <p className="text-[11px] font-semibold text-luma-ink-soft uppercase tracking-wider">
            Session Reflections
          </p>
          {observations.map((obs, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs text-luma-ink leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-luma-forest mt-0.5 flex-shrink-0" />
              <span>{obs}</span>
            </div>
          ))}
          {recommendedNextActivity && (
            <div className="pt-2 border-t border-luma-border text-xs text-luma-forest font-medium">
              <strong>Next Idea:</strong> {recommendedNextActivity}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <Button
            ref={homeButtonRef}
            onClick={handleHomeAction}
            variant="secondary"
            size="md"
            icon={Home}
            className="w-1/2"
          >
            Home
          </Button>

          <Button
            onClick={handlePlayAgainAction}
            variant="terracotta"
            size="md"
            icon={RotateCcw}
            className="w-1/2"
          >
            Play Again
          </Button>
        </div>
      </div>
    </div>
  );
}
