import { describe, it, expect, beforeEach } from 'vitest';
import { SessionMetricsTracker } from '../src/engine/metrics';

describe('SessionMetricsTracker', () => {
  let tracker;

  beforeEach(() => {
    tracker = new SessionMetricsTracker('goNoGo', 2);
  });

  it('records correct hits and calculates accuracy', () => {
    tracker.recordHit(350);
    tracker.recordHit(370);
    tracker.recordHit(390);

    const summary = tracker.getSummary();
    expect(summary.correct).toBe(3);
    expect(summary.incorrect).toBe(0);
    expect(summary.accuracy).toBe(100);
    expect(summary.avgReactionTimeMs).toBe(370);
    expect(summary.bestStreak).toBe(3);
  });

  it('correctly quantifies commission errors (impulsive false alarms)', () => {
    tracker.recordHit(400);
    tracker.recordCommissionError(280);

    const summary = tracker.getSummary();
    expect(summary.commissionErrors).toBe(1);
    expect(summary.correct).toBe(1);
    expect(summary.incorrect).toBe(1);
    expect(summary.accuracy).toBe(50);
  });

  it('correctly tracks omission errors (inattention lapses)', () => {
    tracker.recordHit(420);
    tracker.recordOmissionError();

    const summary = tracker.getSummary();
    expect(summary.omissionErrors).toBe(1);
    expect(summary.incorrect).toBe(1);
    expect(summary.currentStreak).toBe(0);
  });
});
