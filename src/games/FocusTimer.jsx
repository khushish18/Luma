import React, { useState, useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { GameShell } from './GameShell';
import { FocusTimerMotif } from '../components/cozy/CozyIllustrations';
import { useAudio } from '../context/AudioContext';
import { SessionMetricsTracker } from '../engine/metrics';
import { getGameConfig } from '../engine/adaptiveEngine';
import { Play, Sparkles } from 'lucide-react';

export const INTERVAL_COMPLETION_BONUS = 100;

export function FocusTimer({ level = 1, onComplete, onExit }) {
  const { playSuccess } = useAudio();
  const config = getGameConfig('focusTimer', level) || {
    durationMinutes: 1,
    breathPacingSeconds: 5,
    checkpointPrompts: 1
  };

  const totalDurationSeconds = config.durationMinutes * 60;
  const [secondsRemaining, setSecondsRemaining] = useState(totalDurationSeconds);
  const [gameState, setGameState] = useState('ready'); // 'ready' | 'playing' | 'paused' | 'finished'
  const [breathPhase, setBreathPhase] = useState('Inhale slowly');
  const [activeCheckpoint, setActiveCheckpoint] = useState(false);
  const [checkpointsDone, setCheckpointsDone] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const metricsRef = useRef(null);
  const timerIntervalRef = useRef(null);
  const breathIntervalRef = useRef(null);
  const checkpointTimeoutRef = useRef(null);
  const gameStateRef = useRef('ready');
  const finishedRef = useRef(false);
  const activeCheckpointRef = useRef(false);
  const secondsRemainingRef = useRef(totalDurationSeconds);
  const checkpointsDoneRef = useRef(0);

  const setSyncedGameState = (nextState) => {
    gameStateRef.current = nextState;
    setGameState(nextState);
  };

  const clearAllTimers = () => {
    clearInterval(timerIntervalRef.current);
    clearInterval(breathIntervalRef.current);
    clearTimeout(checkpointTimeoutRef.current);
  };

  useEffect(() => {
    metricsRef.current = new SessionMetricsTracker('focusTimer', level);
    finishedRef.current = false;
    activeCheckpointRef.current = false;
    checkpointsDoneRef.current = 0;
    setSyncedGameState('ready');
    setFeedback(null);
    setActiveCheckpoint(false);
    setCheckpointsDone(0);
    setSecondsRemaining(totalDurationSeconds);
    secondsRemainingRef.current = totalDurationSeconds;
    return clearAllTimers;
  }, [level, totalDurationSeconds]);

  const scheduleCheckpoint = (remainingSecs) => {
    clearTimeout(checkpointTimeoutRef.current);
    if (!config.checkpointPrompts || config.checkpointPrompts <= 0 || remainingSecs <= 4) {
      return;
    }
    const baseDelaySecs = Math.max(
      10,
      Math.floor(totalDurationSeconds / (config.checkpointPrompts + 1))
    );
    const safeDelaySecs = Math.min(baseDelaySecs, Math.max(4, remainingSecs - 4));

    checkpointTimeoutRef.current = setTimeout(() => {
      if (gameStateRef.current !== 'playing' || finishedRef.current) return;
      activeCheckpointRef.current = true;
      setActiveCheckpoint(true);
    }, safeDelaySecs * 1000);
  };

  const startIntervals = () => {
    clearAllTimers();

    timerIntervalRef.current = setInterval(() => {
      setSecondsRemaining((prev) => {
        const next = Math.max(0, prev - 1);
        secondsRemainingRef.current = next;
        return next;
      });
    }, 1000);

    const breathCycleMs = config.breathPacingSeconds * 1000;
    breathIntervalRef.current = setInterval(() => {
      setBreathPhase((curr) => {
        if (curr === 'Inhale slowly') return 'Hold gently';
        if (curr === 'Hold gently') return 'Exhale ease';
        return 'Inhale slowly';
      });
    }, Math.round(breathCycleMs / 3));
  };

  // Trigger completion safely outside setState updater (React 18 StrictMode compliant).
  // Scoring model: check-ins solely determine correctResponses / omissionErrors / accuracy;
  // completing the calm focus interval independently awards INTERVAL_COMPLETION_BONUS score points.
  useEffect(() => {
    if (gameState === 'playing' && secondsRemaining === 0 && !finishedRef.current) {
      finishedRef.current = true;
      clearAllTimers();
      setSyncedGameState('finished');

      const missedFinalCheckpoint = activeCheckpointRef.current;
      activeCheckpointRef.current = false;
      setActiveCheckpoint(false);
      if (missedFinalCheckpoint) {
        metricsRef.current.recordOmissionError();
      }

      const base = metricsRef.current.getSummary();
      onComplete({
        ...base,
        score: base.score + INTERVAL_COMPLETION_BONUS,
        gameSpecificMetrics: {
          completedIntervals: 1,
          checkIns: checkpointsDoneRef.current
        }
      });
    }
  }, [gameState, secondsRemaining, onComplete]);

  const startGame = () => {
    clearAllTimers();
    finishedRef.current = false;
    activeCheckpointRef.current = false;
    checkpointsDoneRef.current = 0;
    metricsRef.current = new SessionMetricsTracker('focusTimer', level);
    secondsRemainingRef.current = totalDurationSeconds;
    setSecondsRemaining(totalDurationSeconds);
    setBreathPhase('Inhale slowly');
    setActiveCheckpoint(false);
    setCheckpointsDone(0);
    setFeedback(null);
    setSyncedGameState('playing');
    startIntervals();
    scheduleCheckpoint(totalDurationSeconds);
  };

  const handleCheckpointTap = () => {
    if (!activeCheckpointRef.current || gameStateRef.current !== 'playing' || finishedRef.current) {
      return;
    }
    metricsRef.current.recordHit();
    playSuccess(1.1);
    activeCheckpointRef.current = false;
    setActiveCheckpoint(false);

    const nextDone = checkpointsDoneRef.current + 1;
    checkpointsDoneRef.current = nextDone;
    setCheckpointsDone(nextDone);
    if (nextDone < config.checkpointPrompts) {
      scheduleCheckpoint(secondsRemainingRef.current);
    }
    setFeedback({ type: 'success', text: 'Calm focus check-in confirmed.' });
  };

  const togglePause = () => {
    if (gameStateRef.current === 'playing') {
      clearAllTimers();
      metricsRef.current?.pause();
      setSyncedGameState('paused');
    } else if (gameStateRef.current === 'paused') {
      metricsRef.current?.resume();
      setSyncedGameState('playing');
      startIntervals();
      if (!activeCheckpointRef.current && checkpointsDoneRef.current < config.checkpointPrompts) {
        scheduleCheckpoint(secondsRemainingRef.current);
      }
    }
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const elapsed = totalDurationSeconds - secondsRemaining;

  return (
    <GameShell
      title="Focus Timer"
      instruction="Breathe steadily with the circle and tap gentle check-ins."
      level={level}
      gameState={gameState}
      progressCurrent={elapsed}
      progressTotal={totalDurationSeconds}
      progressLabel={formatTime(secondsRemaining)}
      feedback={feedback}
      canPause={gameState === 'playing' || gameState === 'paused'}
      onPauseToggle={togglePause}
      onRestart={startGame}
      onExit={() => {
        clearAllTimers();
        onExit();
      }}
      statusSlot={
        gameState !== 'ready' ? (
          <span className="text-xs font-semibold bg-luma-sage-soft text-luma-forest px-3 py-1.5 rounded-lg tabular-nums">
            Check-ins: {checkpointsDone} / {config.checkpointPrompts}
          </span>
        ) : null
      }
      footerTip="Smooth rhythmic breathing helps steady attention."
    >
      {gameState === 'ready' && (
        <div className="text-center max-w-md p-6 space-y-5">
          <FocusTimerMotif className="w-20 h-20 mx-auto" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-semibold text-luma-ink">
              Peaceful Focus Interval
            </h2>
            <p className="text-sm text-luma-ink-muted leading-relaxed">
              Follow the breathing circle for {config.durationMinutes} minute{config.durationMinutes > 1 ? 's' : ''} and tap the soft check-in button when it appears.
            </p>
          </div>
          <Button onClick={startGame} variant="primary" size="lg" icon={Play} className="w-full">
            Begin Focus Timer
          </Button>
        </div>
      )}

      {(gameState === 'playing' || gameState === 'paused') && (
        <div className="flex flex-col items-center justify-center p-6 space-y-8">
          <div className="relative flex items-center justify-center">
            <div
              className={`w-48 h-48 sm:w-56 sm:h-56 rounded-full bg-luma-sage-soft border-4 border-luma-forest flex items-center justify-center transition-transform duration-1000 ${
                breathPhase.includes('Inhale') || breathPhase.includes('Hold')
                  ? 'scale-110'
                  : 'scale-90'
              }`}
            >
              <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-full bg-luma-butter-soft border border-luma-forest/20 flex flex-col items-center justify-center text-center p-4">
                <span className="font-display text-lg font-semibold text-luma-ink">
                  {breathPhase}
                </span>
                <span className="text-xs font-semibold text-luma-forest mt-1 tabular-nums">
                  {formatTime(secondsRemaining)}
                </span>
              </div>
            </div>
          </div>

          {activeCheckpoint ? (
            <button
              type="button"
              onClick={handleCheckpointTap}
              className="px-6 py-3 rounded-xl bg-luma-coral hover:bg-luma-coral-hover text-white font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span>Tap to confirm focus</span>
            </button>
          ) : (
            <p className="text-xs text-luma-ink-soft">
              Follow the circle gently—no rush.
            </p>
          )}
        </div>
      )}
    </GameShell>
  );
}
