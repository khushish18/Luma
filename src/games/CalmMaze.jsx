import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Button } from '../components/Button';
import { GameShell } from './GameShell';
import { CalmMazeMotif } from '../components/cozy/CozyIllustrations';
import { useAudio } from '../context/AudioContext';
import { SessionMetricsTracker } from '../engine/metrics';
import { getGameConfig } from '../engine/adaptiveEngine';
import {
  Play,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Lightbulb,
  Star
} from 'lucide-react';

export function findShortestPath(grid, start, goal) {
  const size = grid.length;
  const queue = [[start]];
  const visited = new Set([`${start.r},${start.c}`]);
  const dirs = [
    { dr: -1, dc: 0 },
    { dr: 1, dc: 0 },
    { dr: 0, dc: -1 },
    { dr: 0, dc: 1 }
  ];

  while (queue.length > 0) {
    const path = queue.shift();
    const curr = path[path.length - 1];
    if (curr.r === goal.r && curr.c === goal.c) {
      return path;
    }

    for (const { dr, dc } of dirs) {
      const nr = curr.r + dr;
      const nc = curr.c + dc;
      const key = `${nr},${nc}`;
      if (
        nr >= 0 &&
        nr < size &&
        nc >= 0 &&
        nc < size &&
        grid[nr][nc] === 0 &&
        !visited.has(key)
      ) {
        visited.add(key);
        queue.push([...path, { r: nr, c: nc }]);
      }
    }
  }
  return null;
}

export function generateSolvableMaze(size, obstacleRatio) {
  const start = { r: 0, c: 0 };
  const goal = { r: size - 1, c: size - 1 };

  for (let attempt = 0; attempt < 40; attempt++) {
    const grid = Array.from({ length: size }, () => Array(size).fill(0));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if ((r === 0 && c === 0) || (r === size - 1 && c === size - 1)) continue;
        if (Math.random() < obstacleRatio) {
          grid[r][c] = 1;
        }
      }
    }
    const path = findShortestPath(grid, start, goal);
    if (path && path.length >= size) {
      return { grid, start, goal, optimalSteps: path.length - 1 };
    }
  }

  const fallback = Array.from({ length: size }, () => Array(size).fill(0));
  for (let r = 1; r < size - 1; r++) {
    if (r % 2 === 1) {
      for (let c = 0; c < size - 1; c++) fallback[r][c] = 1;
    } else {
      for (let c = 1; c < size; c++) fallback[r][c] = 1;
    }
  }
  const path = findShortestPath(fallback, start, goal);
  return {
    grid: fallback,
    start,
    goal,
    optimalSteps: path ? path.length - 1 : size * 2
  };
}

export function CalmMaze({ level = 1, onComplete, onExit }) {
  const { playTap, playSuccess } = useAudio();
  const config = getGameConfig('calmMaze', level);

  const [gameState, setGameState] = useState('ready'); // 'ready' | 'playing' | 'paused' | 'finished'
  const [roundNum, setRoundNum] = useState(1);
  const [maze, setMaze] = useState(null);
  const [playerPos, setPlayerPos] = useState({ r: 0, c: 0 });
  const [visitedKeys, setVisitedKeys] = useState(new Set(['0,0']));
  const [stepsTaken, setStepsTaken] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintCell, setHintCell] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const metricsRef = useRef(null);
  const hintsUsedRef = useRef(0);
  const transitioningRef = useRef(false);
  const transitionTimerRef = useRef(null);
  const runIdRef = useRef(0);

  useEffect(() => {
    metricsRef.current = new SessionMetricsTracker('calmMaze', level);
    return () => {
      runIdRef.current += 1;
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, [level]);

  const loadRound = (nextRound) => {
    const generated = generateSolvableMaze(config.gridSize, config.obstacleRatio);
    transitioningRef.current = false;
    setRoundNum(nextRound);
    setMaze(generated);
    setPlayerPos(generated.start);
    setVisitedKeys(new Set([`${generated.start.r},${generated.start.c}`]));
    setStepsTaken(0);
    setHintCell(null);
  };

  const startGame = () => {
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    runIdRef.current += 1;
    transitioningRef.current = false;
    metricsRef.current = new SessionMetricsTracker('calmMaze', level);
    hintsUsedRef.current = 0;
    setHintsUsed(0);
    setFeedback({ type: 'info', text: 'Guide Pip to the coral star at your own pace.' });
    setGameState('playing');
    loadRound(1);
  };

  const moveBy = useCallback(
    (dr, dc) => {
      if (gameState !== 'playing' || transitioningRef.current || !maze) return;
      const nr = playerPos.r + dr;
      const nc = playerPos.c + dc;
      const size = maze.grid.length;

      if (nr < 0 || nr >= size || nc < 0 || nc >= size) return;
      if (maze.grid[nr][nc] === 1) return;

      const runId = runIdRef.current;

      playTap();
      setHintCell(null);
      setPlayerPos({ r: nr, c: nc });
      setStepsTaken((s) => s + 1);
      setVisitedKeys((prev) => new Set([...prev, `${nr},${nc}`]));

      if (nr === maze.goal.r && nc === maze.goal.c) {
        transitioningRef.current = true;
        metricsRef.current.recordHit();
        playSuccess(1.15);

        if (roundNum >= config.rounds) {
          setFeedback({ type: 'success', text: 'Goal reached! Completing path...' });
          transitionTimerRef.current = setTimeout(() => {
            if (runIdRef.current !== runId) return;
            setGameState('finished');
            const base = metricsRef.current.getSummary();
            onComplete({
              ...base,
              hintsUsed: hintsUsedRef.current,
              gameSpecificMetrics: {
                completedMaze: true,
                hintsUsed: hintsUsedRef.current,
                completionTime: base.duration
              }
            });
          }, 420);
        } else {
          setFeedback({ type: 'success', text: 'Lovely path! Opening next trail...' });
          transitionTimerRef.current = setTimeout(() => {
            if (runIdRef.current !== runId) return;
            loadRound(roundNum + 1);
          }, 600);
        }
      }
    },
    [gameState, maze, playerPos, roundNum, config.rounds, onComplete]
  );

  const handleTileTap = (r, c) => {
    if (gameState !== 'playing' || transitioningRef.current) return;
    const dr = r - playerPos.r;
    const dc = c - playerPos.c;
    if (Math.abs(dr) + Math.abs(dc) === 1) {
      moveBy(dr, dc);
    }
  };

  const handleShowHint = () => {
    if (gameState !== 'playing' || transitioningRef.current || !maze) return;
    const path = findShortestPath(maze.grid, playerPos, maze.goal);
    if (path && path.length > 1) {
      const nextStep = path[1];
      if (hintCell && hintCell.r === nextStep.r && hintCell.c === nextStep.c) {
        return;
      }
      setHintCell(nextStep);
      hintsUsedRef.current += 1;
      setHintsUsed(hintsUsedRef.current);
      metricsRef.current.recordGeneralMiss();
      setFeedback({ type: 'info', text: 'Next gentle step highlighted in yellow.' });
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (gameState !== 'playing' || transitioningRef.current) return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        moveBy(-1, 0);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        moveBy(1, 0);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        moveBy(0, -1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        moveBy(0, 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, moveBy]);

  const togglePause = () => {
    setGameState((prev) => {
      if (prev === 'playing') {
        metricsRef.current?.pause();
        return 'paused';
      }
      metricsRef.current?.resume();
      return 'playing';
    });
  };

  return (
    <GameShell
      title="Calm Maze"
      instruction="Trace a peaceful path from start to the coral star."
      level={level}
      gameState={gameState}
      progressCurrent={roundNum}
      progressTotal={config.rounds}
      progressLabel={`Path ${roundNum} of ${config.rounds}`}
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
        gameState !== 'ready' ? (
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold bg-luma-ivory px-3 py-1.5 rounded-lg border border-luma-border text-luma-ink tabular-nums">
              Steps: {stepsTaken}
            </span>
            <Button
              onClick={handleShowHint}
              variant="peach"
              size="sm"
              icon={Lightbulb}
              disabled={gameState !== 'playing'}
              title="Show next suggested step"
            >
              Hint ({hintsUsed})
            </Button>
          </div>
        ) : null
      }
      footerTip="Use Arrow keys, WASD, adjacent tiles, or the step pad."
    >
      {gameState === 'ready' && (
        <div className="text-center max-w-md p-6 space-y-5">
          <CalmMazeMotif className="w-20 h-20 mx-auto" />
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-semibold text-luma-ink">
              Unhurried Path Planning
            </h2>
            <p className="text-sm text-luma-ink-muted leading-relaxed">
              Guide the traveler dot across {config.rounds} quiet maze{config.rounds > 1 ? 's' : ''} to reach the coral star. No countdowns—use Hint anytime if you get stuck.
            </p>
          </div>
          <Button onClick={startGame} variant="primary" size="lg" icon={Play} className="w-full">
            Start Calm Maze
          </Button>
        </div>
      )}

      {(gameState === 'playing' || gameState === 'paused') && maze && (
        <div className="w-full p-4 sm:p-6 flex flex-col md:flex-row items-center justify-center gap-6 sm:gap-7">
          <div
            style={{
              gridTemplateColumns: `repeat(${maze.grid.length}, minmax(0, 1fr))`
            }}
            className="grid gap-1 sm:gap-1.5 w-full max-w-[320px] sm:max-w-[340px] aspect-square bg-luma-ivory p-2 sm:p-2.5 rounded-2xl border border-luma-border"
          >
            {maze.grid.map((row, r) =>
              row.map((cell, c) => {
                const isPlayer = playerPos.r === r && playerPos.c === c;
                const isGoal = maze.goal.r === r && maze.goal.c === c;
                const isWall = cell === 1;
                const isHint = hintCell && hintCell.r === r && hintCell.c === c;
                const isVisited = visitedKeys.has(`${r},${c}`);
                const isAdjacent =
                  !isWall && Math.abs(r - playerPos.r) + Math.abs(c - playerPos.c) === 1;

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleTileTap(r, c)}
                    disabled={gameState !== 'playing' || isWall || !isAdjacent}
                    aria-label={
                      isPlayer
                        ? 'Current position'
                        : isGoal
                        ? 'Goal star'
                        : isWall
                        ? 'Hedge wall'
                        : 'Open path'
                    }
                    className={`rounded-lg flex items-center justify-center transition-colors ${
                      isWall
                        ? 'bg-luma-forest cursor-default'
                        : isPlayer
                        ? 'bg-luma-forest text-luma-butter ring-2 ring-luma-ink'
                        : isGoal
                        ? 'bg-luma-coral text-white'
                        : isHint
                        ? 'bg-luma-butter ring-2 ring-luma-ink/40 cursor-pointer'
                        : isVisited
                        ? 'bg-luma-sage-soft'
                        : isAdjacent
                        ? 'bg-white hover:bg-luma-blue-soft border border-luma-border cursor-pointer'
                        : 'bg-white border border-luma-border/50'
                    }`}
                  >
                    {isPlayer && (
                      <span className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full bg-luma-butter block" />
                    )}
                    {!isPlayer && isGoal && <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />}
                    {!isPlayer && !isGoal && isHint && (
                      <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-luma-ink/50 block" />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div className="flex flex-col items-center gap-2" aria-label="Maze directional controls">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-luma-ink-soft mb-1">
              Step Controls
            </p>
            <Button
              onClick={() => moveBy(-1, 0)}
              variant="secondary"
              size="md"
              disabled={gameState !== 'playing'}
              aria-label="Move up"
              className="w-12 h-12 p-0"
            >
              <ArrowUp className="w-5 h-5" />
            </Button>
            <div className="flex items-center gap-2">
              <Button
                onClick={() => moveBy(0, -1)}
                variant="secondary"
                size="md"
                disabled={gameState !== 'playing'}
                aria-label="Move left"
                className="w-12 h-12 p-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <Button
                onClick={() => moveBy(1, 0)}
                variant="secondary"
                size="md"
                disabled={gameState !== 'playing'}
                aria-label="Move down"
                className="w-12 h-12 p-0"
              >
                <ArrowDown className="w-5 h-5" />
              </Button>
              <Button
                onClick={() => moveBy(0, 1)}
                variant="secondary"
                size="md"
                disabled={gameState !== 'playing'}
                aria-label="Move right"
                className="w-12 h-12 p-0"
              >
                <ArrowRight className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </GameShell>
  );
}
