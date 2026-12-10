import React, { useState, useEffect, useRef } from 'react';
import { Button } from '../components/Button';
import { GameShell } from './GameShell';
import { MemoryMatchMotif } from '../components/cozy/CozyIllustrations';
import { useAudio } from '../context/AudioContext';
import { SessionMetricsTracker } from '../engine/metrics';
import { getGameConfig } from '../engine/adaptiveEngine';
import {
  Play,
  Sun,
  Moon,
  Star,
  Cloud,
  Flower2,
  TreePine,
  Feather,
  Compass
} from 'lucide-react';

const CARD_ICONS = [
  { id: 'sun', label: 'Sun', icon: Sun, color: 'text-luma-coral', bg: 'bg-luma-butter-soft' },
  { id: 'moon', label: 'Moon', icon: Moon, color: 'text-luma-forest', bg: 'bg-luma-blue-soft' },
  { id: 'star', label: 'Star', icon: Star, color: 'text-luma-ink', bg: 'bg-luma-butter' },
  { id: 'cloud', label: 'Cloud', icon: Cloud, color: 'text-luma-forest', bg: 'bg-luma-blue' },
  { id: 'flower', label: 'Flower', icon: Flower2, color: 'text-luma-coral', bg: 'bg-coralsoft-50' },
  { id: 'tree', label: 'Pine', icon: TreePine, color: 'text-luma-forest', bg: 'bg-luma-sage-soft' },
  { id: 'feather', label: 'Feather', icon: Feather, color: 'text-luma-ink', bg: 'bg-luma-sage' },
  { id: 'compass', label: 'Compass', icon: Compass, color: 'text-luma-forest', bg: 'bg-luma-ivory' },
];

export function MemoryMatch({ level = 1, onComplete, onExit }) {
  const { playSuccess, playTap, playGentleNotice } = useAudio();
  const config = getGameConfig('memoryMatch', level);

  const [cards, setCards] = useState([]);
  const [flippedIndices, setFlippedIndices] = useState([]);
  const [matchedPairs, setMatchedPairs] = useState([]);
  const [moves, setMoves] = useState(0);
  const [gameState, setGameState] = useState('ready'); // 'ready' | 'peeking' | 'playing' | 'finished'
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const metricsRef = useRef(null);
  const flipStartTimeRef = useRef(0);
  const peekTimeoutRef = useRef(null);
  const flipBackTimeoutRef = useRef(null);
  const finishTimeoutRef = useRef(null);
  const runIdRef = useRef(0);
  const movesRef = useRef(0);
  const finishedRef = useRef(false);

  const clearTimers = () => {
    if (peekTimeoutRef.current) clearTimeout(peekTimeoutRef.current);
    if (flipBackTimeoutRef.current) clearTimeout(flipBackTimeoutRef.current);
    if (finishTimeoutRef.current) clearTimeout(finishTimeoutRef.current);
  };

  useEffect(() => {
    metricsRef.current = new SessionMetricsTracker('memoryMatch', level);
    return () => {
      runIdRef.current += 1;
      clearTimers();
    };
  }, [level]);

  const startGame = () => {
    clearTimers();
    runIdRef.current += 1;
    const runId = runIdRef.current;

    metricsRef.current = new SessionMetricsTracker('memoryMatch', level);
    movesRef.current = 0;
    finishedRef.current = false;
    setMatchedPairs([]);
    setFlippedIndices([]);
    setMoves(0);
    setIsProcessing(false);

    const selectedIcons = CARD_ICONS.slice(0, config.totalPairs);
    const deck = [...selectedIcons, ...selectedIcons].map((item, index) => ({
      ...item,
      uniqueKey: `${item.id}_${index}`
    }));

    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    setCards(deck);

    if (config.peekTimeSeconds > 0) {
      setGameState('peeking');
      setFeedback({ type: 'info', text: `Take a quick peek (${config.peekTimeSeconds}s)...` });
      peekTimeoutRef.current = setTimeout(() => {
        if (runIdRef.current !== runId) return;
        setGameState('playing');
        setFeedback({ type: 'info', text: 'Flip two cards to find matching pairs.' });
        flipStartTimeRef.current = performance.now();
      }, config.peekTimeSeconds * 1000);
    } else {
      setGameState('playing');
      setFeedback({ type: 'info', text: 'Flip two cards to find matching pairs.' });
      flipStartTimeRef.current = performance.now();
    }
  };

  const handleCardClick = (index) => {
    if (gameState !== 'playing' || isProcessing) return;
    if (flippedIndices.includes(index) || matchedPairs.includes(cards[index].id)) return;

    const runId = runIdRef.current;
    playTap();
    const newFlipped = [...flippedIndices, index];
    setFlippedIndices(newFlipped);

    if (newFlipped.length === 2) {
      movesRef.current += 1;
      setMoves((m) => m + 1);
      setIsProcessing(true);
      const [firstIdx, secondIdx] = newFlipped;
      const firstCard = cards[firstIdx];
      const secondCard = cards[secondIdx];

      const rt = Math.round(performance.now() - flipStartTimeRef.current);
      flipStartTimeRef.current = performance.now();

      if (firstCard.id === secondCard.id) {
        metricsRef.current.recordHit(rt);
        playSuccess(1.15);
        const newMatched = [...matchedPairs, firstCard.id];
        setMatchedPairs(newMatched);
        setFlippedIndices([]);
        setFeedback({ type: 'success', text: `Matched ${firstCard.label}!` });

        if (newMatched.length === config.totalPairs) {
          finishTimeoutRef.current = setTimeout(() => {
            if (runIdRef.current !== runId) return;
            finishGame();
          }, 280);
        } else {
          setIsProcessing(false);
        }
      } else {
        metricsRef.current.recordGeneralMiss();
        playGentleNotice();
        setFeedback({ type: 'notice', text: 'Not a match—keep those spots in mind.' });
        flipBackTimeoutRef.current = setTimeout(() => {
          if (runIdRef.current !== runId) return;
          setFlippedIndices([]);
          setIsProcessing(false);
        }, 850);
      }
    }
  };

  const finishGame = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setGameState('finished');
    const base = metricsRef.current.getSummary();
    onComplete({
      ...base,
      gameSpecificMetrics: {
        pairsMatched: config.totalPairs,
        movesCount: movesRef.current
      }
    });
  };

  const gridColsClass =
    config.cols === 2 ? 'grid-cols-2 max-w-[260px]' :
    config.cols === 3 ? 'grid-cols-3 max-w-[340px]' :
    'grid-cols-4 max-w-[420px]';

  return (
    <GameShell
      title="Memory Match"
      instruction="Flip two cards at a time to pair matching symbols."
      level={level}
      gameState={gameState}
      progressCurrent={matchedPairs.length}
      progressTotal={config.totalPairs}
      progressLabel={`${matchedPairs.length} / ${config.totalPairs} pairs`}
      feedback={feedback}
      canPause={false}
      onRestart={startGame}
      onExit={() => {
        runIdRef.current += 1;
        clearTimers();
        onExit();
      }}
      statusSlot={
        gameState !== 'ready' ? (
          <span className="text-xs font-semibold bg-luma-ivory px-3 py-1.5 rounded-lg border border-luma-border text-luma-ink tabular-nums">
            Moves: {moves}
          </span>
        ) : null
      }
      footerTip="Take your time—remembering card positions trains visual working memory."
    >
      {gameState === 'ready' && (
        <div className="text-center max-w-md p-6 space-y-5">
          <MemoryMatchMotif className="w-20 h-16 mx-auto" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-semibold text-luma-ink">
              Find Matching Pairs
            </h2>
            <p className="text-sm text-luma-ink-muted leading-relaxed">
              Match all {config.totalPairs} pairs of symbols.
              {config.peekTimeSeconds > 0
                ? ` You will get a ${config.peekTimeSeconds}-second preview before cards flip down.`
                : ' Flip cards two at a time to uncover pairs.'}
            </p>
          </div>
          <Button onClick={startGame} variant="primary" size="lg" icon={Play} className="w-full">
            Start Memory Match
          </Button>
        </div>
      )}

      {(gameState === 'peeking' || gameState === 'playing') && (
        <div className={`grid ${gridColsClass} gap-2.5 sm:gap-3.5 w-full p-4 sm:p-6`}>
          {cards.map((card, idx) => {
            const isFlipped = flippedIndices.includes(idx);
            const isMatched = matchedPairs.includes(card.id);
            const isRevealed = gameState === 'peeking' || isFlipped || isMatched;
            const IconComp = card.icon;

            return (
              <button
                key={card.uniqueKey}
                type="button"
                onClick={() => handleCardClick(idx)}
                aria-label={isRevealed ? card.label : `Hidden card ${idx + 1}`}
                aria-pressed={isRevealed}
                disabled={gameState !== 'playing' || isMatched || isFlipped || isProcessing}
                className={`aspect-square rounded-2xl border-2 transition-all duration-200 flex items-center justify-center ${
                  isMatched
                    ? 'bg-luma-sage-soft border-luma-forest/40 opacity-65'
                    : isRevealed
                    ? `${card.bg} border-luma-ink`
                    : 'bg-luma-ivory hover:bg-luma-ivory-deep border-luma-border hover:border-luma-ink/40 cursor-pointer'
                }`}
              >
                {isRevealed ? (
                  <IconComp className={`w-7 h-7 sm:w-9 sm:h-9 ${card.color}`} />
                ) : (
                  <span className="w-3 h-3 rounded-full bg-luma-forest/25" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </GameShell>
  );
}
