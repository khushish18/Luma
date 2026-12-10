import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '../components/Button';
import { GameShell } from './GameShell';
import { RuleSwitchMotif } from '../components/cozy/CozyIllustrations';
import { useAudio } from '../context/AudioContext';
import { SessionMetricsTracker } from '../engine/metrics';
import { getGameConfig } from '../engine/adaptiveEngine';
import { Play, Shuffle } from 'lucide-react';

const RULE_SHAPES = [
  { id: 'circle', label: 'Circle' },
  { id: 'triangle', label: 'Triangle' }
];

const RULE_COLORS = [
  { id: 'forest', label: 'Forest Green', hex: '#214B3D' },
  { id: 'coral', label: 'Coral', hex: '#E9785A' }
];

function TokenShapeSvg({ shapeId, colorHex, className = 'w-20 h-20' }) {
  if (shapeId === 'circle') {
    return (
      <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
        <circle cx="40" cy="40" r="28" fill={colorHex} stroke="#202722" strokeWidth="3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 80" fill="none" className={className} aria-hidden="true">
      <path
        d="M40 12L68 64H12L40 12Z"
        fill={colorHex}
        stroke="#202722"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function generateRuleSwitchTrials(config) {
  const trials = [];
  let currentRule = 'color';

  for (let i = 0; i < config.totalTrials; i++) {
    const justSwitched =
      config.allowMixedRules && i > 0 && i % config.switchEvery === 0;
    if (justSwitched) {
      currentRule = currentRule === 'color' ? 'shape' : 'color';
    }

    const shape = RULE_SHAPES[Math.floor(Math.random() * RULE_SHAPES.length)];
    const color = RULE_COLORS[Math.floor(Math.random() * RULE_COLORS.length)];

    trials.push({
      id: i,
      rule: currentRule,
      justSwitched,
      shape,
      color
    });
  }

  return trials;
}

export function RuleSwitch({ level = 1, onComplete, onExit }) {
  const { playSuccess, playGentleNotice } = useAudio();
  const config = getGameConfig('ruleSwitch', level);

  const [gameState, setGameState] = useState('ready'); // 'ready' | 'playing' | 'paused' | 'finishing' | 'finished'
  const [trials, setTrials] = useState([]);
  const [trialIndex, setTrialIndex] = useState(0);
  const [ruleSwitchErrors, setRuleSwitchErrors] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const metricsRef = useRef(null);
  const trialStartRef = useRef(performance.now());
  const ruleSwitchErrorsRef = useRef(0);
  const successfulSwitchesRef = useRef(0);
  const finishingRef = useRef(false);
  const finishTimerRef = useRef(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    metricsRef.current = new SessionMetricsTracker('ruleSwitch', level);
    return () => {
      runIdRef.current += 1;
      if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    };
  }, [level]);

  const startGame = () => {
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    runIdRef.current += 1;
    finishingRef.current = false;

    const generated = generateRuleSwitchTrials(config);
    metricsRef.current = new SessionMetricsTracker('ruleSwitch', level);
    ruleSwitchErrorsRef.current = 0;
    successfulSwitchesRef.current = 0;
    setRuleSwitchErrors(0);
    setTrials(generated);
    setTrialIndex(0);
    setFeedback(null);
    setGameState('playing');
    trialStartRef.current = performance.now();
  };

  const currentTrial = trials[trialIndex] || null;

  const handleSortChoice = useCallback(
    (binKey) => {
      if (gameState !== 'playing' || finishingRef.current || !currentTrial) return;

      const runId = runIdRef.current;
      const rt = Math.round(performance.now() - trialStartRef.current);
      trialStartRef.current = performance.now();

      const isCorrect =
        currentTrial.rule === 'shape'
          ? (binKey === 'A' && currentTrial.shape.id === 'circle') ||
            (binKey === 'B' && currentTrial.shape.id === 'triangle')
          : (binKey === 'A' && currentTrial.color.id === 'forest') ||
            (binKey === 'B' && currentTrial.color.id === 'coral');

      if (isCorrect) {
        metricsRef.current.recordHit(rt);
        if (currentTrial.justSwitched) {
          successfulSwitchesRef.current += 1;
        }
        playSuccess(1.1);
        setFeedback({ type: 'success', text: `Sorted correctly · ${rt}ms` });
      } else {
        metricsRef.current.recordCommissionError(rt);
        playGentleNotice();

        const prevTrial = trialIndex > 0 ? trials[trialIndex - 1] : null;
        const nearSwitch =
          currentTrial.justSwitched || (prevTrial && prevTrial.justSwitched);
        if (nearSwitch) {
          ruleSwitchErrorsRef.current += 1;
          setRuleSwitchErrors(ruleSwitchErrorsRef.current);
        }

        setFeedback({
          type: 'notice',
          text:
            currentTrial.rule === 'shape'
              ? 'Check the active rule: sort by SHAPE!'
              : 'Check the active rule: sort by COLOR!'
        });
      }

      const nextIdx = trialIndex + 1;
      if (nextIdx >= trials.length) {
        finishingRef.current = true;
        setGameState('finishing');
        finishTimerRef.current = setTimeout(() => {
          if (runIdRef.current !== runId) return;
          setGameState('finished');
          const base = metricsRef.current.getSummary();
          onComplete({
            ...base,
            ruleSwitchErrors: ruleSwitchErrorsRef.current,
            gameSpecificMetrics: {
              ruleSwitchErrors: ruleSwitchErrorsRef.current,
              successfulSwitches: successfulSwitchesRef.current
            }
          });
        }, 320);
      } else {
        setTrialIndex(nextIdx);
      }
    },
    [gameState, currentTrial, trialIndex, trials, onComplete]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (gameState !== 'playing' || finishingRef.current) return;
      if (e.key === 'ArrowLeft' || e.key === '1') {
        e.preventDefault();
        handleSortChoice('A');
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        e.preventDefault();
        handleSortChoice('B');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, handleSortChoice]);

  const togglePause = () => {
    if (gameState === 'playing') {
      metricsRef.current?.pause();
      setGameState('paused');
    } else if (gameState === 'paused') {
      metricsRef.current?.resume();
      trialStartRef.current = performance.now();
      setGameState('playing');
    }
  };

  return (
    <GameShell
      title="Rule Switch"
      instruction="Sort each card using the active rule shown above."
      level={level}
      gameState={gameState}
      progressCurrent={trialIndex + (gameState === 'finishing' || gameState === 'finished' ? 1 : 0)}
      progressTotal={config.totalTrials}
      progressLabel={`Card ${Math.min(trialIndex + 1, config.totalTrials)} of ${config.totalTrials}`}
      feedback={feedback}
      canPause={gameState === 'playing' || gameState === 'paused'}
      onPauseToggle={togglePause}
      onRestart={startGame}
      onExit={() => {
        runIdRef.current += 1;
        if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
        onExit();
      }}
      statusSlot={
        gameState !== 'ready' ? (
          <span className="text-xs font-semibold bg-luma-ivory px-3 py-1.5 rounded-lg border border-luma-border text-luma-ink tabular-nums">
            Switch slips: {ruleSwitchErrors}
          </span>
        ) : null
      }
      footerTip="Use the sorting buttons below or Left / Right arrow keys."
    >
      {gameState === 'ready' && (
        <div className="text-center max-w-md p-6 space-y-5">
          <RuleSwitchMotif className="w-20 h-20 mx-auto" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-semibold text-luma-ink">
              Follow the Switching Rule
            </h2>
            <p className="text-sm text-luma-ink-muted leading-relaxed">
              Sort {config.totalTrials} cards into the matching tray.{' '}
              {config.allowMixedRules
                ? 'Watch the banner closely—the rule switches between Color and Shape!'
                : 'Practice sorting steadily by Color first.'}
            </p>
          </div>
          <Button onClick={startGame} variant="primary" size="lg" icon={Play} className="w-full">
            Start Rule Switch
          </Button>
        </div>
      )}

      {(gameState === 'playing' || gameState === 'paused' || gameState === 'finishing') && currentTrial && (
        <div className="w-full max-w-lg p-4 sm:p-6 flex flex-col items-center justify-between gap-6">
          <div
            className={`w-full rounded-2xl px-5 py-3 flex items-center justify-center gap-2.5 border ${
              currentTrial.justSwitched
                ? 'bg-luma-butter border-luma-ink text-luma-ink'
                : currentTrial.rule === 'color'
                ? 'bg-luma-blue-soft border-luma-blue text-luma-ink'
                : 'bg-luma-sage-soft border-luma-sage text-luma-forest'
            }`}
          >
            {currentTrial.justSwitched && <Shuffle className="w-4 h-4" />}
            <span className="text-xs font-bold uppercase tracking-wider">
              {currentTrial.justSwitched ? 'Rule Switched! ' : 'Active Rule: '}
            </span>
            <span className="font-display text-base sm:text-lg font-semibold">
              Sort by {currentTrial.rule === 'color' ? 'COLOR' : 'SHAPE'}
            </span>
          </div>

          <div className="w-36 h-36 rounded-3xl bg-luma-ivory border-2 border-luma-ink/20 flex flex-col items-center justify-center gap-2">
            <TokenShapeSvg
              shapeId={currentTrial.shape.id}
              colorHex={currentTrial.color.hex}
              className="w-20 h-20"
            />
            <span className="text-xs font-medium text-luma-ink-muted">
              {currentTrial.color.label} {currentTrial.shape.label}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full">
            <button
              type="button"
              onClick={() => handleSortChoice('A')}
              disabled={gameState !== 'playing'}
              className="rounded-2xl bg-luma-ivory hover:bg-luma-ivory-deep border-2 border-luma-border hover:border-luma-forest p-4 flex flex-col items-center justify-center gap-2 transition-colors min-h-[104px]"
            >
              {currentTrial.rule === 'color' ? (
                <>
                  <span className="w-8 h-8 rounded-full bg-luma-forest border border-luma-ink/20" />
                  <span className="text-sm font-semibold text-luma-ink">Forest Green</span>
                </>
              ) : (
                <>
                  <TokenShapeSvg shapeId="circle" colorHex="#EBF3F6" className="w-9 h-9" />
                  <span className="text-sm font-semibold text-luma-ink">Circles</span>
                </>
              )}
              <span className="text-[10px] font-semibold uppercase tracking-wider text-luma-ink-soft">
                Left / Key 1
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSortChoice('B')}
              disabled={gameState !== 'playing'}
              className="rounded-2xl bg-luma-ivory hover:bg-luma-ivory-deep border-2 border-luma-border hover:border-luma-forest p-4 flex flex-col items-center justify-center gap-2 transition-colors min-h-[104px]"
            >
              {currentTrial.rule === 'color' ? (
                <>
                  <span className="w-8 h-8 rounded-full bg-luma-coral border border-luma-ink/20" />
                  <span className="text-sm font-semibold text-luma-ink">Coral</span>
                </>
              ) : (
                <>
                  <TokenShapeSvg shapeId="triangle" colorHex="#EBF3F6" className="w-9 h-9" />
                  <span className="text-sm font-semibold text-luma-ink">Triangles</span>
                </>
              )}
              <span className="text-[10px] font-semibold uppercase tracking-wider text-luma-ink-soft">
                Right / Key 2
              </span>
            </button>
          </div>
        </div>
      )}
    </GameShell>
  );
}
