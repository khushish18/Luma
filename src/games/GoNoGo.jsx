import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '../components/Button';
import { GameShell } from './GameShell';
import { GoNoGoMotif } from '../components/cozy/CozyIllustrations';
import { useAudio } from '../context/AudioContext';
import { SessionMetricsTracker } from '../engine/metrics';
import { getGameConfig } from '../engine/adaptiveEngine';
import { Play, Check, Hand } from 'lucide-react';

export function GoNoGo({ level = 1, onComplete, onExit }) {
  const { playSuccess, playGentleNotice } = useAudio();
  const config = getGameConfig('goNoGo', level);

  const [gameState, setGameState] = useState('ready'); // 'ready' | 'playing' | 'paused' | 'finished'
  const [currentStimulus, setCurrentStimulus] = useState(null);
  const [roundIndex, setRoundIndex] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const metricsRef = useRef(null);
  const timerRef = useRef(null);
  const gameStateRef = useRef('ready');
  const runIdRef = useRef(0);
  const roundRef = useRef(0);
  const respondedRef = useRef(false);

  const setSyncedState = (nextState) => {
    gameStateRef.current = nextState;
    setGameState(nextState);
  };

  useEffect(() => {
    metricsRef.current = new SessionMetricsTracker('goNoGo', level);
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
    setCurrentStimulus(null);
    const summary = metricsRef.current.getSummary();
    onComplete(summary);
  };

  const handleStimulusTimeout = (type, round, runId) => {
    if (runIdRef.current !== runId || gameStateRef.current !== 'playing') return;

    if (type === 'GO') {
      metricsRef.current.recordOmissionError();
      setFeedback({ type: 'notice', text: 'Missed a green Go signal.' });
    } else {
      metricsRef.current.recordHit();
      playSuccess(1.05);
      setFeedback({ type: 'success', text: 'Great steady pause!' });
    }
    scheduleNextStimulus(round + 1, runId);
  };

  const presentStimulus = (round, runId) => {
    if (runIdRef.current !== runId || gameStateRef.current !== 'playing') return;

    const isNoGo = Math.random() < config.noGoProbability;
    const type = isNoGo ? 'NOGO' : 'GO';
    respondedRef.current = false;

    setCurrentStimulus({
      type,
      spawnTime: performance.now()
    });

    timerRef.current = setTimeout(() => {
      handleStimulusTimeout(type, round, runId);
    }, config.stimulusDurationMs);
  };

  const scheduleNextStimulus = (round, runId) => {
    if (runIdRef.current !== runId || gameStateRef.current !== 'playing') return;

    if (round > config.totalRounds) {
      finishGame();
      return;
    }

    roundRef.current = round;
    setRoundIndex(round);
    setCurrentStimulus(null);
    respondedRef.current = false;

    timerRef.current = setTimeout(() => {
      presentStimulus(round, runId);
    }, config.isiMs);
  };

  const startGame = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    runIdRef.current += 1;
    const runId = runIdRef.current;

    metricsRef.current = new SessionMetricsTracker('goNoGo', level);
    roundRef.current = 0;
    respondedRef.current = false;
    setRoundIndex(0);
    setCurrentStimulus(null);
    setFeedback(null);
    setSyncedState('playing');
    scheduleNextStimulus(1, runId);
  };

  const handleTap = useCallback(() => {
    if (gameStateRef.current !== 'playing' || !currentStimulus || respondedRef.current) return;

    if (timerRef.current) clearTimeout(timerRef.current);
    respondedRef.current = true;

    const rt = Math.round(performance.now() - currentStimulus.spawnTime);

    if (currentStimulus.type === 'GO') {
      metricsRef.current.recordHit(rt);
      playSuccess(1.2);
      setFeedback({ type: 'success', text: `Good tap · ${rt}ms` });
    } else {
      metricsRef.current.recordCommissionError(rt);
      playGentleNotice();
      setFeedback({ type: 'notice', text: 'Wait on red signals—no rush!' });
    }

    scheduleNextStimulus(roundRef.current + 1, runIdRef.current);
  }, [currentStimulus]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code === 'Space' && gameStateRef.current === 'playing') {
        e.preventDefault();
        handleTap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTap]);

  const togglePause = () => {
    if (gameStateRef.current === 'playing') {
      if (timerRef.current) clearTimeout(timerRef.current);
      metricsRef.current?.pause();
      setCurrentStimulus(null);
      setSyncedState('paused');
    } else if (gameStateRef.current === 'paused') {
      metricsRef.current?.resume();
      setSyncedState('playing');
      scheduleNextStimulus(roundRef.current || 1, runIdRef.current);
    }
  };

  return (
    <GameShell
      title="Go / No-Go"
      instruction="Tap on green Go signals. Hold still on red signals."
      level={level}
      gameState={gameState}
      progressCurrent={roundIndex}
      progressTotal={config.totalRounds}
      progressLabel={`Signal ${roundIndex} of ${config.totalRounds}`}
      feedback={feedback}
      canPause={gameState === 'playing' || gameState === 'paused'}
      onPauseToggle={togglePause}
      onRestart={startGame}
      onExit={() => {
        runIdRef.current += 1;
        if (timerRef.current) clearTimeout(timerRef.current);
        onExit();
      }}
      stageClassName="cursor-pointer"
      onStageClick={handleTap}
      footerTip={
        gameState === 'playing'
          ? 'Tap anywhere in the play area or press Spacebar for green Go signals.'
          : 'Practice pausing before acting.'
      }
    >
      {gameState === 'ready' && (
        <div className="text-center max-w-md p-6 space-y-5">
          <GoNoGoMotif className="w-24 h-14 mx-auto" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-semibold text-luma-ink">
              Tap on Green, Hold on Red
            </h2>
            <p className="text-sm text-luma-ink-muted leading-relaxed">
              When you see the <strong>Forest Green Go</strong> circle, tap or press Spacebar. When the <strong>Coral Hold</strong> signal appears, keep your hands still.
            </p>
          </div>
          <Button onClick={startGame} variant="primary" size="lg" icon={Play} className="w-full">
            Start Go / No-Go
          </Button>
        </div>
      )}

      {gameState === 'playing' && currentStimulus && (
        <div className="text-center p-6">
          {currentStimulus.type === 'GO' ? (
            <div
              data-game-stimulus="true"
              className="w-44 h-44 sm:w-52 sm:h-52 rounded-full bg-luma-forest text-white flex flex-col items-center justify-center border-4 border-luma-butter shadow-luma-editorial"
            >
              <Check className="w-16 h-16 stroke-[3] text-luma-butter" />
              <span className="text-sm font-bold uppercase tracking-wider mt-2">
                Tap Now
              </span>
            </div>
          ) : (
            <div
              data-game-stimulus="true"
              className="w-44 h-44 sm:w-52 sm:h-52 rounded-full bg-luma-coral text-white flex flex-col items-center justify-center border-4 border-luma-ink/20 shadow-luma-editorial"
            >
              <Hand className="w-16 h-16 stroke-[2.5]" />
              <span className="text-sm font-bold uppercase tracking-wider mt-2">
                Hold Still
              </span>
            </div>
          )}
        </div>
      )}

      {gameState === 'playing' && !currentStimulus && (
        <p className="text-sm font-medium text-luma-ink-soft">Watch the center...</p>
      )}
    </GameShell>
  );
}
