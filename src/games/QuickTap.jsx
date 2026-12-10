import React, { useState, useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { GameShell } from './GameShell';
import { QuickTapMotif } from '../components/cozy/CozyIllustrations';
import { useAudio } from '../context/AudioContext';
import { SessionMetricsTracker } from '../engine/metrics';
import { getGameConfig } from '../engine/adaptiveEngine';
import { Play } from 'lucide-react';

export function QuickTap({ level = 1, onComplete, onExit }) {
  const { playSuccess, playTap, playGentleNotice } = useAudio();
  const config = getGameConfig('quickTap', level);

  const [gameState, setGameState] = useState('ready'); // 'ready' | 'playing' | 'paused' | 'finished'
  const [currentTarget, setCurrentTarget] = useState(null);
  const [roundIndex, setRoundIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const metricsRef = useRef(null);
  const timerRef = useRef(null);
  const gameStateRef = useRef('ready');
  const roundRef = useRef(0);
  const runIdRef = useRef(0);

  const setSyncedState = (nextState) => {
    gameStateRef.current = nextState;
    setGameState(nextState);
  };

  useEffect(() => {
    metricsRef.current = new SessionMetricsTracker('quickTap', level);
    return () => {
      runIdRef.current += 1;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [level]);

  const finishGame = () => {
    if (gameStateRef.current === 'finished') return;
    runIdRef.current += 1;
    if (timerRef.current) clearTimeout(timerRef.current);
    setSyncedState('finished');
    setCurrentTarget(null);
    const base = metricsRef.current.getSummary();
    onComplete({
      ...base,
      gameSpecificMetrics: {
        targetsHit: base.correctResponses,
        missedTargets: base.omissionErrors,
        streak: base.bestStreak
      }
    });
  };

  const handleMiss = (expectedRound, runId) => {
    if (runIdRef.current !== runId || gameStateRef.current !== 'playing') return;

    metricsRef.current.recordOmissionError();
    playGentleNotice();

    setStreak(0);
    setFeedback({ type: 'notice', text: 'That one drifted past—stay ready.' });
    setCurrentTarget(null);

    scheduleNextSpawn(expectedRound + 1, runId);
  };

  const spawnTarget = (roundNum, runId) => {
    if (runIdRef.current !== runId || gameStateRef.current !== 'playing') return;

    const x = Math.floor(Math.random() * 72) + 14;
    const y = Math.floor(Math.random() * 68) + 16;

    setCurrentTarget({
      x,
      y,
      id: Date.now(),
      spawnTime: performance.now()
    });

    timerRef.current = setTimeout(() => {
      handleMiss(roundNum, runId);
    }, config.targetDurationMs);
  };

  const scheduleNextSpawn = (nextRound, runId) => {
    if (runIdRef.current !== runId || gameStateRef.current !== 'playing') return;

    if (nextRound > config.targetCount) {
      finishGame();
      return;
    }

    roundRef.current = nextRound;
    setRoundIndex(nextRound);
    setCurrentTarget(null);

    timerRef.current = setTimeout(() => {
      spawnTarget(nextRound, runId);
    }, Math.round(config.spawnIntervalMs * 0.4));
  };

  const startGame = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    runIdRef.current += 1;
    const runId = runIdRef.current;

    metricsRef.current = new SessionMetricsTracker('quickTap', level);
    roundRef.current = 0;
    setStreak(0);
    setRoundIndex(0);
    setCurrentTarget(null);
    setFeedback(null);
    setSyncedState('playing');
    scheduleNextSpawn(1, runId);
  };

  const handleTargetClick = (e) => {
    e.stopPropagation();
    if (gameStateRef.current !== 'playing' || !currentTarget) return;

    if (timerRef.current) clearTimeout(timerRef.current);

    const reactionTime = Math.round(performance.now() - currentTarget.spawnTime);
    metricsRef.current.recordHit(reactionTime);
    playSuccess(1 + Math.min(0.4, streak * 0.05));

    setStreak((prev) => prev + 1);
    setFeedback({ type: 'success', text: `Nice catch · ${reactionTime}ms` });
    setCurrentTarget(null);

    scheduleNextSpawn(roundRef.current + 1, runIdRef.current);
  };

  const togglePause = () => {
    if (gameStateRef.current === 'playing') {
      if (timerRef.current) clearTimeout(timerRef.current);
      metricsRef.current?.pause();
      setCurrentTarget(null);
      setSyncedState('paused');
    } else if (gameStateRef.current === 'paused') {
      metricsRef.current?.resume();
      setSyncedState('playing');
      spawnTarget(roundRef.current || 1, runIdRef.current);
    }
  };

  const safeMarginPx = config.targetRadiusPx + 8;

  return (
    <GameShell
      title="Quick Tap"
      instruction="Tap each glowing target before it fades."
      level={level}
      gameState={gameState}
      progressCurrent={roundIndex}
      progressTotal={config.targetCount}
      progressLabel={`Target ${roundIndex} of ${config.targetCount}`}
      feedback={feedback}
      canPause={gameState === 'playing' || gameState === 'paused'}
      onPauseToggle={togglePause}
      onRestart={startGame}
      onExit={() => {
        runIdRef.current += 1;
        if (timerRef.current) clearTimeout(timerRef.current);
        onExit();
      }}
      statusSlot={
        gameState !== 'ready' ? (
          <span className="text-xs font-semibold bg-luma-butter-soft text-luma-ink px-3 py-1.5 rounded-lg tabular-nums">
            Streak: {streak}
          </span>
        ) : null
      }
      stageClassName="cursor-default"
      onStageClick={() => {
        if (gameStateRef.current === 'playing' && currentTarget) {
          playTap();
        }
      }}
      footerTip="Rest your gaze near the center of the canvas and tap smoothly."
    >
      {gameState === 'ready' && (
        <div className="text-center max-w-md p-6 space-y-5">
          <QuickTapMotif className="w-20 h-20 mx-auto" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-semibold text-luma-ink">
              Spot &amp; Tap
            </h2>
            <p className="text-sm text-luma-ink-muted leading-relaxed">
              {config.targetCount} gentle targets will appear one at a time. Tap each circle before it disappears.
            </p>
          </div>
          <Button onClick={startGame} variant="terracotta" size="lg" icon={Play} className="w-full">
            Start Quick Tap
          </Button>
        </div>
      )}

      {gameState === 'playing' && currentTarget && (
        <button
          type="button"
          data-game-stimulus="true"
          onClick={handleTargetClick}
          aria-label="Target circle"
          style={{
            position: 'absolute',
            left: `clamp(${safeMarginPx}px, ${currentTarget.x}%, calc(100% - ${safeMarginPx}px))`,
            top: `clamp(${safeMarginPx}px, ${currentTarget.y}%, calc(100% - ${safeMarginPx}px))`,
            width: `${config.targetRadiusPx * 2}px`,
            height: `${config.targetRadiusPx * 2}px`,
            transform: 'translate(-50%, -50%)',
          }}
          className="rounded-full bg-luma-forest hover:bg-luma-forest-hover text-white border-4 border-luma-butter shadow-luma-editorial flex items-center justify-center active:scale-95 transition-transform animate-gentle-pulse cursor-pointer"
        >
          <span className="w-4 h-4 rounded-full bg-luma-coral" />
        </button>
      )}
    </GameShell>
  );
}
