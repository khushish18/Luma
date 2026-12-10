import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  validateCoachRequest,
  anonymizeMetricsForAI,
  validateAndNormalizeCoachResponse
} from '../functions/coachValidation';
import { CoachRateLimiter, FirestoreRateLimiter } from '../functions/coachRateLimiter';
import { requestOpenAICoach, CoachBackendError } from '../functions/coachService';
import { handleCoachRequest } from '../functions/coachHandler';
import { requestAiCoach } from '../src/firebase/aiCoach';
import { validateCoachUiResponse } from '../src/engine/coachClient';
import { AiCoachSection } from '../src/dashboard/AiCoachSection';
import { AccessibilityProvider } from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { AuthProvider } from '../src/context/AuthContext';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
}

function setupBrowserGlobals() {
  globalThis.localStorage = createMemoryStorage();
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.document = {
    documentElement: {
      classList: {
        add: () => {},
        remove: () => {}
      }
    },
    getElementById: () => null,
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

describe('Luma AI Coach — Auth, Isolation & Privacy Stripping', () => {
  it('rejects unauthenticated requests and client-supplied UID spoofing', async () => {
    const fetchSessions = vi.fn();

    await expect(
      handleCoachRequest(
        { auth: null, data: { mode: 'insights', dateRange: '7d' } },
        { fetchUserSessionsAndLevels: fetchSessions, apiKey: 'test-key' }
      )
    ).rejects.toMatchObject({ code: 'unauthenticated' });

    await expect(
      handleCoachRequest(
        {
          auth: { uid: 'verified_uid_1' },
          data: { mode: 'insights', targetUid: 'other_child_uid' }
        },
        { fetchUserSessionsAndLevels: fetchSessions, apiKey: 'test-key' }
      )
    ).rejects.toMatchObject({ code: 'permission-denied' });

    expect(fetchSessions).not.toHaveBeenCalled();
  });

  it('rejects oversized payloads and invalid ask questions', () => {
    const huge = { mode: 'ask', question: 'a'.repeat(5000) };
    expect(validateCoachRequest(huge).valid).toBe(false);
    expect(validateCoachRequest({ mode: 'ask', question: 'hi' }).valid).toBe(false);
    expect(
      validateCoachRequest({ mode: 'ask', question: '<b>Which game next?</b>', dateRange: '7d' })
    ).toEqual({
      valid: true,
      mode: 'ask',
      dateRange: '7d',
      question: 'Which game next?'
    });
  });

  it('strips all PII, excludes incomplete sessions, and forwards only anonymized metrics', () => {
    const ref = new Date('2026-12-08T12:00:00.000Z');
    const rawSessions = [
      {
        sessionId: 'secret_sess_1',
        uid: 'private_uid_999',
        userId: 'private_uid_999',
        email: 'parent@private.com',
        childName: 'Aarav',
        gameId: 'quickTap',
        accuracy: 92,
        duration: 60,
        difficultyLevel: 2,
        completedAt: '2026-12-08T09:00:00.000Z',
        completionStatus: 'completed'
      },
      {
        sessionId: 'inc_1',
        gameId: 'goNoGo',
        accuracy: 10,
        completionStatus: 'incomplete',
        completedAt: '2026-12-08T10:00:00.000Z'
      }
    ];

    const anonymized = anonymizeMetricsForAI(rawSessions, { quickTap: 2 }, '7d', ref);
    const serialized = JSON.stringify(anonymized);

    expect(serialized).not.toContain('private_uid_999');
    expect(serialized).not.toContain('parent@private.com');
    expect(serialized).not.toContain('Aarav');
    expect(serialized).not.toContain('secret_sess_1');
    expect(anonymized.totalCompletedSessions).toBe(1);
    expect(anonymized.averageAccuracy).toBe(92);
  });

  it('returns insufficientData cleanly when no completed sessions exist without invoking OpenAI', async () => {
    const aiSpy = vi.fn();
    const res = await handleCoachRequest(
      { auth: { uid: 'empty_user_1' }, data: { mode: 'insights', dateRange: '7d' } },
      {
        fetchUserSessionsAndLevels: async () => ({ sessions: [], levelsMap: {} }),
        apiKey: 'test-key',
        aiRequester: aiSpy,
        rateLimiter: new CoachRateLimiter()
      }
    );

    expect(aiSpy).not.toHaveBeenCalled();
    expect(res.insufficientData).toBe(true);
    expect(res.recommendedGames[0].gameId).toBe('focusTimer');
  });

  it('isolates session queries strictly by verified auth.uid across multiple users', async () => {
    const storeByUid = {
      uid_alpha: {
        sessions: [
          {
            sessionId: 'a1',
            gameId: 'quickTap',
            accuracy: 95,
            duration: 45,
            completedAt: new Date().toISOString(),
            completionStatus: 'completed'
          }
        ],
        levelsMap: { quickTap: 3 }
      },
      uid_beta: {
        sessions: [
          {
            sessionId: 'b1',
            gameId: 'calmMaze',
            accuracy: 80,
            duration: 60,
            completedAt: new Date().toISOString(),
            completionStatus: 'completed'
          }
        ],
        levelsMap: { calmMaze: 2 }
      }
    };

    const capturedPayloads = [];
    const mockAi = async ({ anonymizedMetrics }) => {
      capturedPayloads.push(anonymizedMetrics);
      return {
        weeklySummary: 'Practiced calmly.',
        strengths: ['Consistent sessions'],
        practiceOpportunities: [],
        recommendedGames: [{ gameId: 'quickTap', gameName: 'Quick Tap', reason: 'Keep rhythm.' }],
        explanation: 'Practiced calmly.',
        confidenceOrDataLimitations: 'Real telemetry.',
        suggestedQuestions: []
      };
    };

    await handleCoachRequest(
      { auth: { uid: 'uid_alpha' }, data: { mode: 'insights', dateRange: '7d' } },
      {
        fetchUserSessionsAndLevels: async (uid) => storeByUid[uid],
        apiKey: 'test-key',
        rateLimiter: new CoachRateLimiter(),
        aiRequester: mockAi
      }
    );

    await handleCoachRequest(
      { auth: { uid: 'uid_beta' }, data: { mode: 'insights', dateRange: '7d' } },
      {
        fetchUserSessionsAndLevels: async (uid) => storeByUid[uid],
        apiKey: 'test-key',
        rateLimiter: new CoachRateLimiter(),
        aiRequester: mockAi
      }
    );

    expect(capturedPayloads).toHaveLength(2);
    expect(
      capturedPayloads[0].perGameSummary.find((g) => g.gameId === 'quickTap')
        .completedSessionsInPeriod
    ).toBe(1);
    expect(
      capturedPayloads[0].perGameSummary.find((g) => g.gameId === 'calmMaze')
        .completedSessionsInPeriod
    ).toBe(0);
    expect(
      capturedPayloads[1].perGameSummary.find((g) => g.gameId === 'calmMaze')
        .completedSessionsInPeriod
    ).toBe(1);
    expect(
      capturedPayloads[1].perGameSummary.find((g) => g.gameId === 'quickTap')
        .completedSessionsInPeriod
    ).toBe(0);
  });
});

describe('Luma AI Coach — Model Response Validation, Provider Errors & Rate Limits', () => {
  it('validates structured model JSON, filters invalid gameIds, strips HTML, and blocks clinical claims', () => {
    const validated = validateAndNormalizeCoachResponse({
      weeklySummary: '<script>alert(1)</script>Child practiced 3 calm sessions this week.',
      strengths: ['Consistent rhythm in Quick Tap'],
      practiceOpportunities: ['Try Pattern Sequence for variety'],
      recommendedGames: [
        { gameId: 'patternSequence', reason: 'Balances visual speed with memory recall.' },
        { gameId: 'inventedGame99', reason: 'Should be filtered out.' }
      ],
      explanation: 'This shows clinical improvement in ADHD severity.',
      confidenceOrDataLimitations: 'Based on 3 sessions.'
    });

    expect(validated.weeklySummary).toBe('alert(1)Child practiced 3 calm sessions this week.');
    expect(validated.recommendedGames).toHaveLength(1);
    expect(validated.recommendedGames[0].gameId).toBe('patternSequence');
    expect(validated.explanation).not.toMatch(/adhd\s+severity|clinical\s+improvement/i);

    expect(() => validateAndNormalizeCoachResponse('not-json')).toThrow('INVALID_MODEL_RESPONSE');
    expect(() => validateCoachUiResponse({ strengths: ['Missing summary'] })).toThrow();
  });

  it('handles OpenAI 429 rate limits, 500 provider errors, and timeouts gracefully without leaking keys', async () => {
    const metrics = anonymizeMetricsForAI([], {}, '7d');

    await expect(
      requestOpenAICoach({
        apiKey: 'sk-secret-value-never-exposed',
        anonymizedMetrics: metrics,
        fetchFn: async () => ({ ok: false, status: 429 })
      })
    ).rejects.toMatchObject({ code: 'resource-exhausted' });

    try {
      await requestOpenAICoach({
        apiKey: 'sk-secret-value-never-exposed',
        anonymizedMetrics: metrics,
        fetchFn: async () => ({ ok: false, status: 500 })
      });
    } catch (err) {
      expect(err).toBeInstanceOf(CoachBackendError);
      expect(err.message).not.toContain('sk-secret-value');
    }

    const limiter = new CoachRateLimiter({ maxRequests: 2, windowMs: 60_000 });
    expect(limiter.checkAndConsume('uid_1', 1000).allowed).toBe(true);
    expect(limiter.checkAndConsume('uid_1', 2000).allowed).toBe(true);
    expect(limiter.checkAndConsume('uid_1', 3000).allowed).toBe(false);
    // Separate user bucket stays unaffected
    expect(limiter.checkAndConsume('uid_2', 3000).allowed).toBe(true);
  });

  it('sends valid anonymized OpenAI JSON request and handles 401 and AbortError timeouts', async () => {
    const metrics = anonymizeMetricsForAI(
      [
        {
          sessionId: 's_ok',
          childName: 'Hidden',
          gameId: 'quickTap',
          accuracy: 91,
          duration: 50,
          completedAt: new Date().toISOString(),
          completionStatus: 'completed'
        }
      ],
      { quickTap: 2 },
      '7d'
    );

    let capturedInit = null;
    const okRes = await requestOpenAICoach({
      apiKey: 'sk-server-only-key',
      anonymizedMetrics: metrics,
      mode: 'ask',
      question: 'Which game should we practise next?',
      fetchFn: async (_url, init) => {
        capturedInit = init;
        return {
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    weeklySummary: '1 session completed cleanly.',
                    strengths: ['High accuracy in Quick Tap'],
                    practiceOpportunities: ['Try Pattern Sequence next'],
                    recommendedGames: [
                      { gameId: 'patternSequence', reason: 'Builds memory recall.' }
                    ],
                    explanation: 'Try Pattern Sequence next for variety.',
                    confidenceOrDataLimitations: 'Based on 1 session.',
                    suggestedQuestions: ['How has practice consistency changed this week?']
                  })
                }
              }
            ]
          })
        };
      }
    });

    expect(okRes.recommendedGames[0].gameId).toBe('patternSequence');
    expect(capturedInit.headers.Authorization).toBe('Bearer sk-server-only-key');
    expect(capturedInit.body).not.toContain('Hidden');
    expect(JSON.parse(capturedInit.body).response_format).toEqual({ type: 'json_object' });

    await expect(
      requestOpenAICoach({
        apiKey: 'sk-server-only-key',
        anonymizedMetrics: metrics,
        fetchFn: async () => ({ ok: false, status: 401 })
      })
    ).rejects.toMatchObject({ code: 'failed-precondition' });

    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    await expect(
      requestOpenAICoach({
        apiKey: 'sk-server-only-key',
        anonymizedMetrics: metrics,
        fetchFn: async () => {
          throw abortErr;
        }
      })
    ).rejects.toMatchObject({ code: 'deadline-exceeded' });
  });

  it('enforces FirestoreRateLimiter atomically across concurrent multi-instance requests and blocks client access in rules', async () => {
    // Simulated transactional Firestore backing store shared across multiple instances
    const docs = new Map();
    let txLock = Promise.resolve();
    const fakeFirestore = {
      collection: (col) => ({
        doc: (id) => ({ path: `${col}/${id}` })
      }),
      runTransaction: (fn) => {
        const run = txLock.then(async () => {
          const pendingWrites = new Map();
          const tx = {
            get: async (ref) => {
              const data = docs.get(ref.path);
              return { exists: Boolean(data), data: () => data };
            },
            set: (ref, data) => {
              pendingWrites.set(ref.path, { ...(docs.get(ref.path) || {}), ...data });
            }
          };
          const result = await fn(tx);
          for (const [k, v] of pendingWrites.entries()) {
            docs.set(k, v);
          }
          return result;
        });
        txLock = run.catch(() => {});
        return run;
      }
    };

    // Two separate Cloud Function instances sharing the same Firestore database
    const instance1Limiter = new FirestoreRateLimiter(fakeFirestore, {
      maxRequests: 3,
      windowMs: 60_000
    });
    const instance2Limiter = new FirestoreRateLimiter(fakeFirestore, {
      maxRequests: 3,
      windowMs: 60_000
    });

    const concurrent = await Promise.all([
      instance1Limiter.checkAndConsume('uid_burst', 10_000),
      instance2Limiter.checkAndConsume('uid_burst', 10_100),
      instance1Limiter.checkAndConsume('uid_burst', 10_200),
      instance2Limiter.checkAndConsume('uid_burst', 10_300),
      instance1Limiter.checkAndConsume('uid_burst', 10_400)
    ]);

    expect(concurrent.filter((r) => r.allowed)).toHaveLength(3);
    expect(concurrent.filter((r) => !r.allowed)).toHaveLength(2);

    // After sliding window expires, requests are allowed again
    const afterWindow = await instance2Limiter.checkAndConsume('uid_burst', 75_000);
    expect(afterWindow.allowed).toBe(true);

    // Fails closed with 'unavailable' if rate limiter DB transaction fails
    const failingLimiter = {
      checkAndConsume: async () => {
        throw new Error('Firestore unreachable');
      }
    };
    await expect(
      handleCoachRequest(
        { auth: { uid: 'uid_fail' }, data: { mode: 'insights', dateRange: '7d' } },
        {
          fetchUserSessionsAndLevels: async () => ({ sessions: [], levelsMap: {} }),
          apiKey: 'test-key',
          rateLimiter: failingLimiter
        }
      )
    ).rejects.toMatchObject({ code: 'unavailable' });

    // Confirm _rateLimits is blocked from client SDK access via firestore.rules catch-all deny
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('match /{document=**}');
    expect(rules).toContain('allow read, write: if false;');
  });
});

describe('Luma AI Coach — Demo Mode, Frontend UI & Secret Safety', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('rejects cleanly in Demo Mode without faking AI responses and renders honest Demo UI', async () => {
    await expect(
      requestAiCoach({
        mode: 'insights',
        currentUser: { uid: 'guest_123', isDemo: true }
      })
    ).rejects.toMatchObject({ code: 'demo-mode' });

    const demoHtml = renderToStaticMarkup(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          AccessibilityProvider,
          null,
          React.createElement(
            AudioProvider,
            null,
            React.createElement(AiCoachSection, {
              currentUser: { uid: 'guest_123', isDemo: true },
              isDemoMode: true,
              hasCompletedSessions: true,
              dateRange: '7d'
            })
          )
        )
      )
    );
    expect(demoHtml).toContain('AI Coach Unavailable in Local Demo Mode');
    expect(demoHtml).not.toContain('Generate Coach Insights');

    const cloudEmptyHtml = renderToStaticMarkup(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          AccessibilityProvider,
          null,
          React.createElement(
            AudioProvider,
            null,
            React.createElement(AiCoachSection, {
              currentUser: { uid: 'firebase_u1', isDemo: false },
              isDemoMode: false,
              hasCompletedSessions: false,
              dateRange: '7d'
            })
          )
        )
      )
    );
    expect(cloudEmptyHtml).toContain('Complete an Activity to Unlock AI Coach');

    const cloudReadyHtml = renderToStaticMarkup(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          AccessibilityProvider,
          null,
          React.createElement(
            AudioProvider,
            null,
            React.createElement(AiCoachSection, {
              currentUser: { uid: 'firebase_u1', isDemo: false },
              isDemoMode: false,
              hasCompletedSessions: true,
              dateRange: '7d'
            })
          )
        )
      )
    );
    expect(cloudReadyHtml).toContain('Generate Coach Insights');
    expect(cloudReadyHtml).toContain('Ask Luma');
  });

  it('contains zero OpenAI API keys or server secrets in client source code', () => {
    const walk = (dir) =>
      fs.readdirSync(dir).flatMap((f) => {
        const p = path.join(dir, f);
        return fs.statSync(p).isDirectory() ? walk(p) : [p];
      });
    for (const file of walk(path.resolve('src'))) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toContain('OPENAI_API_KEY');
      expect(content).not.toMatch(/sk-[A-Za-z0-9]{20,}/);
    }
  });
});
