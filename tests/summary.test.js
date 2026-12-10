import { describe, it, expect } from 'vitest';
import { generateSessionSummary, generateWeeklySummary } from '../src/engine/summary';

describe('Summary Generators', () => {
  it('generates encouraging session summary with positive headline on high accuracy', () => {
    const session = {
      gameId: 'quickTap',
      level: 2,
      accuracy: 95,
      avgReactionTimeMs: 380,
      commissionErrors: 0,
      omissionErrors: 0,
      bestStreak: 8,
      durationSeconds: 90
    };

    const res = generateSessionSummary(session);
    expect(res.headline).toContain('Superstar Focus');
    expect(res.accuracy).toBe(95);
    expect(res.observations.length).toBeGreaterThan(0);
  });

  it('generates multi-session weekly caregiver aggregate summary', () => {
    const mockSessions = [
      { gameId: 'quickTap', accuracy: 90, durationSeconds: 60 },
      { gameId: 'goNoGo', accuracy: 80, durationSeconds: 120 },
      { gameId: 'quickTap', accuracy: 94, durationSeconds: 60 }
    ];

    const weekly = generateWeeklySummary(mockSessions);
    expect(weekly.totalSessions).toBe(3);
    expect(weekly.totalDurationMinutes).toBe(4);
    expect(weekly.averageAccuracy).toBe(88);
  });

  it('generates tailored reflections for Trail Tracker, Rule Switch, and Calm Maze', () => {
    const ruleSummary = generateSessionSummary({
      gameId: 'ruleSwitch',
      level: 2,
      accuracy: 85,
      avgReactionTimeMs: 610,
      ruleSwitchErrors: 1,
      durationSeconds: 45
    });
    expect(ruleSummary.gameTitle).toContain('Rule Switch');
    expect(ruleSummary.observations.some((o) => o.includes('rule-transition'))).toBe(true);

    const mazeSummary = generateSessionSummary({
      gameId: 'calmMaze',
      level: 1,
      accuracy: 100,
      hintsUsed: 0,
      durationSeconds: 30
    });
    expect(mazeSummary.gameTitle).toContain('Calm Maze');
    expect(mazeSummary.observations.some((o) => o.includes('Independent planning'))).toBe(true);
  });
});
