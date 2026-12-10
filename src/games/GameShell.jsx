import React, { useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { useModalFocusTrap } from '../hooks/useModalFocusTrap';
import { ArrowLeft, Pause, Play, RotateCcw } from 'lucide-react';

/**
 * Shared Gameplay Shell for all 8 Luma activities.
 * Provides consistent header, level indicator, session progress bar,
 * pause/resume/restart/exit controls, calm feedback banner, and distraction-free stage.
 */
export function GameShell({
  title,
  instruction,
  level = 1,
  gameState, // 'ready' | 'playing' | 'paused' | 'displaying' | 'player_turn' | 'peeking' | 'finished'
  progressCurrent = 0,
  progressTotal = 0,
  progressLabel = '',
  statusSlot = null,
  feedback = null, // { type: 'success' | 'notice' | 'info', text: string }
  canPause = false,
  onPauseToggle,
  onRestart,
  onExit,
  footerTip = '',
  stageClassName = '',
  onStageClick,
  children
}) {
  const isPaused = gameState === 'paused';
  const pauseDialogRef = useRef(null);
  const showProgress =
    gameState !== 'ready' && progressTotal > 0;
  const pct =
    progressTotal > 0
      ? Math.min(100, Math.round((progressCurrent / progressTotal) * 100))
      : 0;

  useModalFocusTrap({
    isOpen: isPaused,
    dialogRef: pauseDialogRef,
    onEscape: () => {
      if (canPause && onPauseToggle) {
        onPauseToggle();
      }
    }
  });

  useEffect(() => {
    if (!canPause || !onPauseToggle || typeof window === 'undefined') return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && gameState === 'playing') {
        e.preventDefault();
        onPauseToggle();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canPause, onPauseToggle, gameState]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 sm:py-6 flex flex-col min-h-[calc(100vh-88px)] select-none">
      {/* Top Studio Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-luma-border">
        <div className="flex items-center gap-3 min-w-0">
          <Button onClick={onExit} variant="ghost" size="sm" icon={ArrowLeft}>
            Exit
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-lg sm:text-xl font-semibold text-luma-ink truncate">
                {title}
              </h1>
              <span className="text-xs font-semibold text-luma-forest bg-luma-sage-soft px-2.5 py-0.5 rounded-full">
                Level {level} / 5
              </span>
            </div>
            {instruction && (
              <p className="text-xs text-luma-ink-muted truncate mt-0.5">{instruction}</p>
            )}
          </div>
        </div>

        {/* Live Session Controls & Status */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          {statusSlot}

          {gameState !== 'ready' && (
            <>
              {canPause && onPauseToggle && (
                <Button
                  onClick={onPauseToggle}
                  variant="secondary"
                  size="sm"
                  icon={isPaused ? Play : Pause}
                >
                  {isPaused ? 'Resume' : 'Pause'}
                </Button>
              )}

              {onRestart && (
                <Button
                  onClick={onRestart}
                  variant="secondary"
                  size="sm"
                  icon={RotateCcw}
                  aria-label="Restart activity"
                >
                  Restart
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Session Progress Bar & Calm Feedback */}
      {(showProgress || feedback) && (
        <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {showProgress ? (
            <div className="flex items-center gap-3 flex-1 max-w-md">
              <div className="flex-1 h-2 bg-luma-ivory-deep rounded-full overflow-hidden">
                <div
                  className="h-full bg-luma-forest rounded-full transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-luma-ink-muted tabular-nums whitespace-nowrap">
                {progressLabel || `${progressCurrent} / ${progressTotal}`}
              </span>
            </div>
          ) : (
            <div />
          )}

          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={`text-xs font-semibold px-3 py-1 rounded-lg self-start sm:self-auto ${
                feedback.type === 'success'
                  ? 'bg-luma-sage-soft text-luma-forest'
                  : feedback.type === 'notice'
                  ? 'bg-luma-butter-soft text-luma-ink'
                  : 'bg-luma-blue-soft text-luma-ink'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      )}

      {/* Distraction-Free Play Stage */}
      <div
        onClick={onStageClick}
        className={`relative flex-1 my-4 bg-white rounded-3xl border border-luma-border flex flex-col items-center justify-center overflow-hidden min-h-[400px] sm:min-h-[440px] ${stageClassName}`}
      >
        {children}

        {/* Unified Calm Pause Overlay */}
        {isPaused && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-30 bg-luma-ivory/92 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <div
              ref={pauseDialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby="paused-dialog-title"
              className="text-center max-w-sm bg-white rounded-2xl border border-luma-border p-6 space-y-4 shadow-luma-editorial focus:outline-none"
            >
              <h2 id="paused-dialog-title" className="font-display text-xl font-semibold text-luma-ink">
                Activity Paused
              </h2>
              <p className="text-xs sm:text-sm text-luma-ink-muted">
                Take a slow breath. Resume whenever you feel ready.
              </p>
              <div className="flex items-center gap-3">
                {onRestart && (
                  <Button
                    onClick={onRestart}
                    variant="secondary"
                    size="md"
                    icon={RotateCcw}
                    className="w-1/2"
                  >
                    Restart
                  </Button>
                )}
                <Button
                  onClick={onPauseToggle}
                  variant="primary"
                  size="md"
                  icon={Play}
                  className={onRestart ? 'w-1/2' : 'w-full'}
                >
                  Resume
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Tip */}
      {footerTip && (
        <p className="text-center text-xs text-luma-ink-soft pb-1">{footerTip}</p>
      )}
    </div>
  );
}
