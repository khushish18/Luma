import { describe, it, expect } from 'vitest';
import {
  calculateNextLevelV1,
  calculateNextLevelV2,
  getGameConfig,
  LEVEL_MIN,
  LEVEL_MAX
} from '../src/engine/adaptiveEngine';

describe('Adaptive Difficulty Engine', () => {
  describe('calculateNextLevelV1 (Rule-Based)', () => {
    it('increases difficulty when accuracy is >= 90%', () => {
      expect(calculateNextLevelV1(2, 92)).toBe(3);
    });

    it('maintains difficulty when accuracy is between 60% and 89%', () => {
      expect(calculateNextLevelV1(2, 75)).toBe(2);
      expect(calculateNextLevelV1(3, 60)).toBe(3);
      expect(calculateNextLevelV1(3, 89)).toBe(3);
    });

    it('lowers difficulty when accuracy is < 60%', () => {
      expect(calculateNextLevelV1(3, 55)).toBe(2);
    });

    it('respects upper bound of Level 5', () => {
      expect(calculateNextLevelV1(5, 100)).toBe(LEVEL_MAX);
    });

    it('respects lower bound of Level 1', () => {
      expect(calculateNextLevelV1(1, 20)).toBe(LEVEL_MIN);
    });
  });

  describe('calculateNextLevelV2 (Moving Average Smoothing)', () => {
    it('does NOT drop level on an isolated single bad session when moving average is healthy', () => {
      // Historical sessions: [90, 85, 90, 88]. Today's anomalous dip: 40%
      const res = calculateNextLevelV2(3, 40, [90, 85, 90, 88]);
      // Average: (90 + 85 + 90 + 88 + 40) / 5 = 393 / 5 = 78.6%
      expect(res.smoothedAccuracy).toBeGreaterThan(60);
      expect(res.nextLevel).toBe(3);
      expect(res.change).toBe('maintained');
    });

    it('advances level when sustained moving average and current accuracy are strong', () => {
      const res = calculateNextLevelV2(2, 92, [85, 88, 90]);
      expect(res.nextLevel).toBe(3);
      expect(res.change).toBe('increased');
    });

    it('smoothly reduces level when moving average reflects persistent difficulty (< 60%)', () => {
      const res = calculateNextLevelV2(3, 50, [55, 45, 52]);
      expect(res.nextLevel).toBe(2);
      expect(res.change).toBe('decreased');
    });
  });

  describe('getGameConfig', () => {
    it('returns configuration for all 8 mini-games at level 1 to 5', () => {
      const games = [
        'quickTap',
        'goNoGo',
        'patternSequence',
        'memoryMatch',
        'focusTimer',
        'trailTracker',
        'ruleSwitch',
        'calmMaze'
      ];
      games.forEach(gameId => {
        for (let lvl = 1; lvl <= 5; lvl++) {
          const cfg = getGameConfig(gameId, lvl);
          expect(cfg).toBeDefined();
          expect(cfg).not.toBeNull();
        }
      });
    });
  });
});
