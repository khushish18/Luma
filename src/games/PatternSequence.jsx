import React, { useState, useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { GameShell } from './GameShell';
import { PatternSequenceMotif } from '../components/cozy/CozyIllustrations';
import { useAudio } from '../context/AudioContext';
import { SessionMetricsTracker } from '../engine/metrics';
import { getGameConfig } from '../engine/adaptiveEngine';
import { Play } from 'lucide-react';

const PAD_CONFIGS = [
  { id: 0, label: 'Forest', keyNum: '1', idle: 'bg-luma-forest text-white', lit: 'bg-luma-sage text-luma-ink ring-4 ring-luma-ink scale-[1.03]' },
  { id: 1, label: 'Coral', keyNum: '2', idle: 'bg-luma-coral text-white', lit: 'bg-luma-butter text-luma-ink ring-4 ring-luma-ink scale-[1.03]' },
  { id: 2, label: 'Sky', keyNum: '3', idle: 'bg-luma-blue text-luma-ink', lit: 'bg-white text-luma-ink ring-4 ring-luma-forest scale-[1.03]' },
  { id: 3, label: 'Butter', keyNum: '4', idle: 'bg-luma-butter text-luma-ink', lit: 'bg-white text-luma-ink ring-4 ring-luma-coral scale-[1.03]' },
];

export function PatternSequence({ level = 1, onComplete, onExit }) {
  const { playPatternTone, playSuccess, playGentleNotice } = useAudio();
  const config = getGameConfig('patternSequence', level);

  const [gameState, setGameState] = useState('ready'); // 'ready' | 'displaying' | 'player_turn' | 'resolving' | 'finished'
  const [sequence, setSequence] = useState([]);
  const [activePad, setActivePad] = useState(null);
  const [playerStep, setPlayerStep] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const metricsRef = useRef(null);
  const stepStartTimeRef = useRef(0);
  const playbackRunIdRef = useRef(0);
  const endTimeoutRef = useRef(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    metricsRef.current = new SessionMetricsTracker('patternSequence', level);
    return () => {
      playbackRunIdRef.current += 1;
      if (endTimeoutRef.current) clearTimeout(endTimeoutRef.current);
    };
  }, [level]);

  const startGame = () => {
    playbackRunIdRef.current += 1;
    if (endTimeoutRef.current) clearTimeout(endTimeoutRef.current);
    const runId = playbackRunIdRef.current;

    metricsRef.current = new SessionMetricsTracker('patternSequence', level);
    finishedRef.current = false;
    setPlayerStep(0);
    setActivePad(null);
    setFeedback({ type: 'info', text: 'Watch and listen to the pattern...' });

    const newSeq = [];
    for (let i = 0; i < config.sequenceLength; i++) {
      newSeq.push(Math.floor(Math.random() * config.padCount));
    }
    setSequence(newSeq);
    setGameState('displaying');
    playSequenceAnimation(newSeq, runId);
  };

  const playSequenceAnimation = async (seq, runId) => {
    await new Promise((r) => setTimeout(r, 500));
    if (playbackRunIdRef.current !== runId) return;

    for (let i = 0; i < seq.length; i++) {
      if (playbackRunIdRef.current !== runId) return;
      const padId = seq[i];
      setActivePad(padId);
      playPatternTone(padId);
      await new Promise((r) => setTimeout(r, config.flashSpeedMs));
      if (playbackRunIdRef.current !== runId) return;
      setActivePad(null);
      await new Promise((r) => setTimeout(r, 200));
    }

    if (playbackRunIdRef.current !== runId) return;
    setPlayerStep(0);
    setGameState('player_turn');
    setFeedback({ type: 'info', text: 'Your turn! Tap the pads in the same order.' });
    stepStartTimeRef.current = performance.now();
  };

  const finishGame = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setGameState('finished');
    const base = metricsRef.current.getSummary();
    const seqLen = sequence.length || config.sequenceLength;
    onComplete({
      ...base,
      gameSpecificMetrics: {
        sequenceLength: seqLen,
        recallAccuracy: base.accuracy
      }
    });
  };

  const handlePadClick = (padId) => {
    if (gameState !== 'player_turn') return;

    const runId = playbackRunIdRef.current;
    const rt = Math.round(performance.now() - stepStartTimeRef.current);
    stepStartTimeRef.current = performance.now();

    setActivePad(padId);
    playPatternTone(padId);
    setTimeout(() => {
      if (playbackRunIdRef.current === runId) {
        setActivePad(null);
      }
    }, 220);

    const expectedPadId = sequence[playerStep];

    if (padId === expectedPadId) {
      metricsRef.current.recordHit(rt);
      const nextStep = playerStep + 1;
      setPlayerStep(nextStep);
      setFeedback({ type: 'success', text: `Step ${nextStep} of ${sequence.length} matched.` });

      if (nextStep === sequence.length) {
        setGameState('resolving');
        endTimeoutRef.current = setTimeout(() => {
          if (playbackRunIdRef.current !== runId) return;
          playSuccess(1.25);
          finishGame();
        }, 350);
      }
    } else {
      metricsRef.current.recordCommissionError(rt);
      playGentleNotice();
      setFeedback({ type: 'notice', text: 'Close! Let\'s wrap up this round.' });
      setGameState('resolving');
      endTimeoutRef.current = setTimeout(() => {
        if (playbackRunIdRef.current !== runId) return;
        finishGame();
      }, 650);
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (gameState !== 'player_turn') return;
      const num = Number(e.key);
      if (num >= 1 && num <= config.padCount) {
        handlePadClick(num - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, playerStep, sequence, config.padCount]);

  return (
    <GameShell
      title="Pattern Sequence"
      instruction="Watch and hear the chimes, then repeat the sequence."
      level={level}
      gameState={gameState}
      progressCurrent={gameState === 'player_turn' || gameState === 'resolving' ? playerStep : 0}
      progressTotal={sequence.length || config.sequenceLength}
      progressLabel={`Step ${playerStep} of ${sequence.length || config.sequenceLength}`}
      feedback={feedback}
      canPause={false}
      onRestart={startGame}
      onExit={() => {
        playbackRunIdRef.current += 1;
        if (endTimeoutRef.current) clearTimeout(endTimeoutRef.current);
        onExit();
      }}
      footerTip="You can tap the colored pads or press keys 1–4."
    >
      {gameState === 'ready' && (
        <div className="text-center max-w-md p-6 space-y-5">
          <PatternSequenceMotif className="w-16 h-16 mx-auto" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-semibold text-luma-ink">
              Watch, Listen &amp; Repeat
            </h2>
            <p className="text-sm text-luma-ink-muted leading-relaxed">
              The {config.padCount} tone pads will chime a {config.sequenceLength}-step melody. Repeat the pattern in the exact same order.
            </p>
          </div>
          <Button onClick={startGame} variant="primary" size="lg" icon={Play} className="w-full">
            Start Pattern Sequence
          </Button>
        </div>
      )}

      {(gameState === 'displaying' || gameState === 'player_turn' || gameState === 'resolving') && (
        <div className="w-full max-w-sm p-6 flex flex-col items-center gap-6">
          <div className="grid grid-cols-2 gap-4 w-full aspect-square max-w-[300px]">
            {PAD_CONFIGS.slice(0, config.padCount).map((pad) => {
              const isLit = activePad === pad.id;
              return (
                <button
                  key={pad.id}
                  type="button"
                  data-game-stimulus="true"
                  onClick={() => handlePadClick(pad.id)}
                  disabled={gameState !== 'player_turn'}
                  aria-label={`${pad.label} tone pad (key ${pad.keyNum})`}
                  className={`rounded-2xl border-2 border-luma-ink/20 transition-all duration-150 flex flex-col items-center justify-center gap-1 ${
                    isLit ? pad.lit : `${pad.idle} hover:brightness-95`
                  }`}
                >
                  <span className="text-xs font-bold opacity-80">{pad.keyNum}</span>
                  <span className="text-sm font-semibold">{pad.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </GameShell>
  );
}
