import { describe, it, expect } from 'vitest';
import { computeChildProgress, calculateSessionStars, DAILY_GOAL_TARGET } from '../src/engine/childProgress';

describe('Child Progress Helper', () => {
  it('computes stars per session accuracy tier', () => {
    expect(calculateSessionStars({ accuracy: 92 })).toBe(3);
    expect(calculateSessionStars({ accuracy: 80 })).toBe(2);
    expect(calculateSessionStars({ accuracy: 55 })).toBe(1);
  });

  it('derives today count, total stars, and consecutive streak from real sessions', () => {
    const ref = new Date('2026-11-28T12:00:00.000Z');
    const sessions = [
      {
        sessionId: 's1',
        gameId: 'quickTap',
        accuracy: 92,
        durationSeconds: 90,
        timestamp: '2026-11-28T09:00:00.000Z'
      },
      {
        sessionId: 's2',
        gameId: 'goNoGo',
        accuracy: 80,
        durationSeconds: 60,
        timestamp: '2026-11-27T10:00:00.000Z'
      },
      {
        sessionId: 's3',
        gameId: 'memoryMatch',
        accuracy: 70,
        durationSeconds: 90,
        timestamp: '2026-11-26T10:00:00.000Z'
      }
    ];

    const res = computeChildProgress(sessions, ref);
    expect(res.dailyGoalTarget).toBe(DAILY_GOAL_TARGET);
    expect(res.todayGamesCompleted).toBe(1);
    expect(res.starsEarned).toBe(6); // 3 + 2 + 1
    expect(res.currentStreakDays).toBe(3);
    expect(res.totalSessions).toBe(3);
    expect(res.totalCalmMinutes).toBe(4);
    expect(res.badges.find((b) => b.id === 'trail_explorer')?.unlocked).toBe(true);
    expect(res.badges.find((b) => b.id === 'steady_rhythm')?.unlocked).toBe(true);
  });

  it('returns zeroed metrics cleanly when there are no sessions', () => {
    const res = computeChildProgress([], new Date('2026-11-28T12:00:00.000Z'));
    expect(res.todayGamesCompleted).toBe(0);
    expect(res.starsEarned).toBe(0);
    expect(res.currentStreakDays).toBe(0);
    expect(res.badges.every((b) => !b.unlocked)).toBe(true);
  });
});
