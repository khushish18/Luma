import { describe, it, expect, beforeEach } from 'vitest';
import { SessionService } from '../src/firebase/sessions';
import { getGameConfig } from '../src/engine/adaptiveEngine';
import { buildTrailTrackerRound } from '../src/games/TrailTracker';
import { generateRuleSwitchTrials } from '../src/games/RuleSwitch';
import { generateSolvableMaze, findShortestPath } from '../src/games/CalmMaze';
import { GAME_CATALOG } from '../src/games/GamesLibrary';
import { GAME_TITLES_WITH_SKILL } from '../src/engine/summary';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
}

describe('Data Integrity & User Isolation (SessionService)', () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
  });

  it('starts a brand-new user with zero fabricated sessions', async () => {
    const sessions = await SessionService.getUserSessions('fresh_user_1');
    expect(sessions).toEqual([]);
  });

  it('persists sessions per user and isolates data between users', async () => {
    await SessionService.saveSession('user_a', {
      gameId: 'quickTap',
      level: 1,
      accuracy: 92,
      durationSeconds: 35
    });
    await SessionService.saveSession('user_b', {
      gameId: 'calmMaze',
      level: 2,
      accuracy: 100,
      durationSeconds: 40
    });

    const aSessions = await SessionService.getUserSessions('user_a');
    const bSessions = await SessionService.getUserSessions('user_b');

    expect(aSessions).toHaveLength(1);
    expect(aSessions[0].gameId).toBe('quickTap');
    expect(bSessions).toHaveLength(1);
    expect(bSessions[0].gameId).toBe('calmMaze');
  });

  it('clamps and persists per-user game difficulty levels between 1 and 5', () => {
    expect(SessionService.getUserGameLevel('user_a', 'ruleSwitch')).toBe(1);
    SessionService.setUserGameLevel('user_a', 'ruleSwitch', 4);
    expect(SessionService.getUserGameLevel('user_a', 'ruleSwitch')).toBe(4);
    SessionService.setUserGameLevel('user_a', 'ruleSwitch', 99);
    expect(SessionService.getUserGameLevel('user_a', 'ruleSwitch')).toBe(5);
    SessionService.setUserGameLevel('user_a', 'ruleSwitch', -2);
    expect(SessionService.getUserGameLevel('user_a', 'ruleSwitch')).toBe(1);
    expect(SessionService.getUserGameLevel('user_b', 'ruleSwitch')).toBe(1);
  });
});

describe('New Game Mechanics Verification', () => {
  it('Trail Tracker generates exact target count and grid items for levels 1-5', () => {
    for (let lvl = 1; lvl <= 5; lvl++) {
      const cfg = getGameConfig('trailTracker', lvl);
      const round = buildTrailTrackerRound(cfg);
      expect(round.items).toHaveLength(cfg.totalItems);
      expect(round.items.filter((i) => i.isTarget)).toHaveLength(cfg.targetsPerRound);
    }
  });

  it('Rule Switch keeps Level 1 steady and switches rules on Levels 2-5', () => {
    const lvl1Trials = generateRuleSwitchTrials(getGameConfig('ruleSwitch', 1));
    expect(lvl1Trials).toHaveLength(8);
    expect(lvl1Trials.every((t) => t.rule === 'color' && !t.justSwitched)).toBe(true);

    const lvl3Trials = generateRuleSwitchTrials(getGameConfig('ruleSwitch', 3));
    expect(lvl3Trials).toHaveLength(12);
    expect(lvl3Trials.some((t) => t.justSwitched)).toBe(true);
    expect(new Set(lvl3Trials.map((t) => t.rule)).size).toBe(2);
  });

  it('Calm Maze always generates a solvable path across levels 1-5', () => {
    for (let lvl = 1; lvl <= 5; lvl++) {
      const cfg = getGameConfig('calmMaze', lvl);
      const maze = generateSolvableMaze(cfg.gridSize, cfg.obstacleRatio);
      expect(maze.grid).toHaveLength(cfg.gridSize);
      const path = findShortestPath(maze.grid, maze.start, maze.goal);
      expect(path).not.toBeNull();
      expect(path[0]).toEqual(maze.start);
      expect(path[path.length - 1]).toEqual(maze.goal);
    }
  });

  it('registers all 8 playable games consistently across catalog, adaptive engine, and summary', () => {
    expect(GAME_CATALOG).toHaveLength(8);
    const ids = GAME_CATALOG.map((g) => g.id);
    expect(new Set(ids).size).toBe(8);
    ids.forEach((id) => {
      expect(getGameConfig(id, 1)).not.toBeNull();
      expect(getGameConfig(id, 5)).not.toBeNull();
      expect(GAME_TITLES_WITH_SKILL[id]).toBeDefined();
    });
  });
});
