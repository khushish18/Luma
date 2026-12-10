import React, { useState, useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { GameShell } from './GameShell';
import { TrailTrackerMotif } from '../components/cozy/CozyIllustrations';
import { useAudio } from '../context/AudioContext';
import { SessionMetricsTracker } from '../engine/metrics';
import { getGameConfig } from '../engine/adaptiveEngine';
import { Play, Check } from 'lucide-react';

const SHAPES = [
  { id: 'leaf', label: 'Leaf' },
  { id: 'acorn', label: 'Acorn' },
  { id: 'star', label: 'Star' },
  { id: 'shell', label: 'Shell' },
  { id: 'sun', label: 'Sun' }
];

const COLORS = [
  { id: 'forest', label: 'Forest', hex: '#214B3D' },
  { id: 'coral', label: 'Coral', hex: '#E9785A' },
  { id: 'butter', label: 'Butter', hex: '#E9CF72' },
  { id: 'blue', label: 'Sky', hex: '#7FAAC0' }
];

function SpecimenSvg({ shapeId, colorHex, className = 'w-9 h-9' }) {
  switch (shapeId) {
    case 'leaf':
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <path d="M10 34C10 18 20 9 34 9C34 23 25 34 10 34Z" fill={colorHex} stroke="#202722" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 32L27 17" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" opacity="0.8" />
        </svg>
      );
    case 'acorn':
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <path d="M13 20H31C31 29 27 35 22 36C17 35 13 29 13 20Z" fill={colorHex} stroke="#202722" strokeWidth="2" />
          <path d="M10 20C10 14 15 11 22 11C29 11 34 14 34 20H10Z" fill="#202722" />
          <path d="M22 11V7" stroke="#202722" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'star':
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <path
            d="M22 6L26.5 16L37 17.5L29.2 24.8L31.2 35.5L22 30.2L12.8 35.5L14.8 24.8L7 17.5L17.5 16L22 6Z"
            fill={colorHex}
            stroke="#202722"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'shell':
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <path
            d="M22 35L10 25C8 17 13 10 22 10C31 10 36 17 34 25L22 35Z"
            fill={colorHex}
            stroke="#202722"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M22 10V33M15 13L21 31M29 13L23 31" stroke="#FFFFFF" strokeWidth="1.5" opacity="0.7" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
          <circle cx="22" cy="22" r="10" fill={colorHex} stroke="#202722" strokeWidth="2" />
          <path d="M22 6V9M22 35V38M6 22H9M35 22H38M11 11L13.5 13.5M30.5 30.5L33 33M33 11L30.5 13.5M13.5 30.5L11 33" stroke="#202722" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}

export function buildTrailTrackerRound(config) {
  const targetShape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  const targetColor = COLORS[Math.floor(Math.random() * COLORS.length)];

  const items = [];
  for (let i = 0; i < config.targetsPerRound; i++) {
    items.push({
      uid: `t_${i}_${Date.now()}_${Math.random()}`,
      shape: targetShape,
      color: targetColor,
      isTarget: true,
      found: false
    });
  }

  const otherShapes = SHAPES.filter((s) => s.id !== targetShape.id);
  const otherColors = COLORS.filter((c) => c.id !== targetColor.id);

  while (items.length < config.totalItems) {
    const shape = otherShapes[Math.floor(Math.random() * otherShapes.length)];
    const useSameColor = config.colorDistractorMatch && Math.random() < 0.45;
    const color = useSameColor
      ? targetColor
      : otherColors[Math.floor(Math.random() * otherColors.length)];

    items.push({
      uid: `d_${items.length}_${Date.now()}_${Math.random()}`,
      shape,
      color,
      isTarget: false,
      found: false
    });
  }

  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }

  return { targetShape, targetColor, items };
}

export function TrailTracker({ level = 1, onComplete, onExit }) {
  const { playSuccess, playGentleNotice } = useAudio();
  const config = getGameConfig('trailTracker', level);

  const [gameState, setGameState] = useState('ready'); // 'ready' | 'playing' | 'paused' | 'finished'
  const [roundNum, setRoundNum] = useState(1);
  const [roundData, setRoundData] = useState(null);
  const [foundCount, setFoundCount] = useState(0);
  const [feedback, setFeedback] = useState(null);

  const metricsRef = useRef(null);
  const lastActionRef = useRef(performance.now());
  const transitioningRef = useRef(false);
  const transitionTimerRef = useRef(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    metricsRef.current = new SessionMetricsTracker('trailTracker', level);
    return () => {
      runIdRef.current += 1;
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, [level]);

  const startRound = (nextRoundNum) => {
    const data = buildTrailTrackerRound(config);
    transitioningRef.current = false;
    setRoundNum(nextRoundNum);
    setRoundData(data);
    setFoundCount(0);
    lastActionRef.current = performance.now();
  };

  const startGame = () => {
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    runIdRef.current += 1;
    transitioningRef.current = false;
    metricsRef.current = new SessionMetricsTracker('trailTracker', level);
    setFeedback(null);
    setGameState('playing');
    startRound(1);
  };

  const handleTileClick = (itemIndex) => {
    if (gameState !== 'playing' || transitioningRef.current || !roundData) return;
    const item = roundData.items[itemIndex];
    if (!item || item.found) return;

    const runId = runIdRef.current;
    const rt = Math.round(performance.now() - lastActionRef.current);
    lastActionRef.current = performance.now();

    if (item.isTarget) {
      metricsRef.current.recordHit(rt);
      playSuccess(1.1);

      const updatedItems = roundData.items.map((it, idx) =>
        idx === itemIndex ? { ...it, found: true } : it
      );
      const nextFound = foundCount + 1;
      setRoundData({ ...roundData, items: updatedItems });
      setFoundCount(nextFound);
      setFeedback({
        type: 'success',
        text: `Found ${nextFound} of ${config.targetsPerRound}!`
      });

      if (nextFound >= config.targetsPerRound) {
        transitioningRef.current = true;
        if (roundNum >= config.totalRounds) {
          transitionTimerRef.current = setTimeout(() => {
            if (runIdRef.current !== runId) return;
            setGameState('finished');
            const base = metricsRef.current.getSummary();
            onComplete({
              ...base,
              gameSpecificMetrics: {
                targetsFound: base.correctResponses,
                missedTargets: base.incorrectResponses
              }
            });
          }, 420);
        } else {
          transitionTimerRef.current = setTimeout(() => {
            if (runIdRef.current !== runId) return;
            setFeedback({ type: 'info', text: 'Next trail ready!' });
            startRound(roundNum + 1);
          }, 550);
        }
      }
    } else {
      metricsRef.current.recordCommissionError(rt);
      playGentleNotice();
      setFeedback({
        type: 'notice',
        text: `Look closely for the ${roundData.targetColor.label} ${roundData.targetShape.label}.`
      });
    }
  };

  const togglePause = () => {
    if (gameState === 'playing') {
      metricsRef.current?.pause();
      setGameState('paused');
    } else if (gameState === 'paused') {
      metricsRef.current?.resume();
      lastActionRef.current = performance.now();
      setGameState('playing');
    }
  };

  const gridColsClass =
    config.gridCols === 3
      ? 'grid-cols-3 max-w-[300px]'
      : config.gridCols === 4
      ? 'grid-cols-4 max-w-[380px]'
      : 'grid-cols-5 max-w-[440px]';

  return (
    <GameShell
      title="Trail Tracker"
      instruction="Scan the field and tap every matching target."
      level={level}
      gameState={gameState}
      progressCurrent={roundNum}
      progressTotal={config.totalRounds}
      progressLabel={`Round ${roundNum} of ${config.totalRounds}`}
      feedback={feedback}
      canPause={gameState === 'playing' || gameState === 'paused'}
      onPauseToggle={togglePause}
      onRestart={startGame}
      onExit={() => {
        runIdRef.current += 1;
        if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
        onExit();
      }}
      statusSlot={
        gameState !== 'ready' && roundData ? (
          <div className="inline-flex items-center gap-2 bg-luma-ivory px-3 py-1 rounded-xl border border-luma-border">
            <SpecimenSvg
              shapeId={roundData.targetShape.id}
              colorHex={roundData.targetColor.hex}
              className="w-6 h-6"
            />
            <span className="text-xs font-semibold text-luma-ink">
              Find {config.targetsPerRound - foundCount} {roundData.targetColor.label} {roundData.targetShape.label}
              {config.targetsPerRound - foundCount > 1 ? 's' : ''}
            </span>
          </div>
        ) : null
      }
      footerTip="Scan row by row to spot matching shapes calmly."
    >
      {gameState === 'ready' && (
        <div className="text-center max-w-md p-6 space-y-5">
          <TrailTrackerMotif className="w-20 h-20 mx-auto" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-semibold text-luma-ink">
              Visual Trail Search
            </h2>
            <p className="text-sm text-luma-ink-muted leading-relaxed">
              Each round shows a target object at the top. Find all {config.targetsPerRound} matching targets hidden among the studio objects across {config.totalRounds} rounds.
            </p>
          </div>
          <Button onClick={startGame} variant="primary" size="lg" icon={Play} className="w-full">
            Start Trail Tracker
          </Button>
        </div>
      )}

      {(gameState === 'playing' || gameState === 'paused') && roundData && (
        <div className="w-full p-3 sm:p-6 flex flex-col items-center gap-4 sm:gap-5">
          <div className="inline-flex items-center gap-3 px-4 py-2 rounded-2xl bg-luma-ivory border border-luma-border">
            <span className="text-xs font-semibold uppercase tracking-wider text-luma-forest">
              Target:
            </span>
            <SpecimenSvg
              shapeId={roundData.targetShape.id}
              colorHex={roundData.targetColor.hex}
              className="w-7 h-7"
            />
            <span className="text-sm font-semibold text-luma-ink">
              {roundData.targetColor.label} {roundData.targetShape.label} ({foundCount}/{config.targetsPerRound})
            </span>
          </div>

          <div className={`grid ${gridColsClass} gap-2 sm:gap-3 w-full`}>
            {roundData.items.map((item, idx) => (
              <button
                key={item.uid}
                type="button"
                onClick={() => handleTileClick(idx)}
                disabled={item.found}
                aria-label={`${item.color.label} ${item.shape.label}`}
                className={`aspect-square rounded-2xl border flex items-center justify-center transition-colors relative ${
                  item.found
                    ? 'bg-luma-sage-soft border-luma-forest cursor-default'
                    : 'bg-luma-ivory hover:bg-luma-ivory-deep border-luma-border hover:border-luma-ink/40 cursor-pointer'
                }`}
              >
                <SpecimenSvg
                  shapeId={item.shape.id}
                  colorHex={item.color.hex}
                  className={`w-7 h-7 sm:w-10 sm:h-10 ${item.found ? 'opacity-45' : ''}`}
                />
                {item.found && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-luma-forest text-white flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </GameShell>
  );
}
