import fs from 'fs';
import path from 'path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mapCoachCallableError } from '../src/engine/coachClient';
import {
  computeCaregiverKpis,
  computeCaregiverGameAnalytics,
  filterSessionsByDateRange
} from '../src/engine/caregiverAnalytics';
import { CaregiverView } from '../src/dashboard/CaregiverView';
import { AiCoachSection } from '../src/dashboard/AiCoachSection';
import {
  buildSparkRuleBasedCoachResponse,
  executeCoachInteraction
} from '../src/engine/sparkCoach';
import { AuthProvider } from '../src/context/AuthContext';
import {
  AccessibilityProvider,
  getDefaultPreferences,
  sanitizePreferences
} from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';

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
  const classes = new Set();
  const attrs = new Map();
  globalThis.localStorage = createMemoryStorage();
  globalThis.window = {
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.document = {
    documentElement: {
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        contains: (c) => classes.has(c)
      },
      setAttribute: (k, v) => attrs.set(k, v)
    }
  };
  return { classes, attrs };
}

/**
 * In-memory Firestore + Firebase Auth test double simulating Spark-plan Firestore
 * document paths (`users/{uid}`, `sessions`, `progress`, `preferences`) without
 * making remote network calls or creating fake data in live Firebase.
 */
function createMockFirebaseEnvironment({ simulateMissingCompositeIndex = false } = {}) {
  const docs = new Map();
  const authUsers = new Map();
  const authState = { currentUser: null, listeners: new Set() };
  const fakeDb = { __type: 'mock-firestore' };
  const fakeAuth = {
    get currentUser() {
      return authState.currentUser;
    }
  };

  const doc = (_db, ...segments) => ({
    kind: 'doc',
    path: segments.join('/'),
    id: segments[segments.length - 1]
  });

  const collection = (_db, ...segments) => ({
    kind: 'collection',
    path: segments.join('/')
  });

  const where = (field, op, value) => ({ type: 'where', field, op, value });
  const orderBy = (field, dir = 'asc') => ({ type: 'orderBy', field, dir });
  const limit = (count) => ({ type: 'limit', count });
  const startAfter = (cursor) => ({ type: 'startAfter', cursor });
  const query = (colRef, ...constraints) => ({
    kind: 'query',
    colRef,
    constraints
  });

  const getDoc = async (ref) => {
    const data = docs.get(ref.path);
    return {
      id: ref.id,
      exists: () => data !== undefined,
      data: () => (data !== undefined ? structuredClone(data) : undefined)
    };
  };

  const setDoc = async (ref, data, options = {}) => {
    const prev = docs.get(ref.path) || {};
    const next = options?.merge ? { ...prev, ...structuredClone(data) } : structuredClone(data);
    docs.set(ref.path, next);
  };

  const getDocs = async (target) => {
    const colPath = target.kind === 'query' ? target.colRef.path : target.path;
    const constraints = target.kind === 'query' ? target.constraints : [];

    const hasWhere = constraints.some((c) => c.type === 'where');
    const hasOrderBy = constraints.some((c) => c.type === 'orderBy');
    if (simulateMissingCompositeIndex && hasWhere && hasOrderBy) {
      const idxErr = new Error('The query requires an index.');
      idxErr.code = 'failed-precondition';
      throw idxErr;
    }

    const prefix = `${colPath}/`;
    let entries = [];
    for (const [docPath, data] of docs.entries()) {
      if (!docPath.startsWith(prefix)) continue;
      const rest = docPath.slice(prefix.length);
      if (rest.includes('/')) continue;
      entries.push({ id: rest, data: structuredClone(data) });
    }

    for (const c of constraints) {
      if (c.type === 'where' && c.op === '==') {
        entries = entries.filter((item) => item.data[c.field] === c.value);
      }
    }
    for (const c of constraints) {
      if (c.type === 'orderBy') {
        const dir = c.dir === 'desc' ? -1 : 1;
        entries.sort((a, b) => {
          const va = String(a.data[c.field] || '');
          const vb = String(b.data[c.field] || '');
          return va < vb ? -1 * dir : va > vb ? 1 * dir : 0;
        });
      }
    }
    for (const c of constraints) {
      if (c.type === 'startAfter' && c.cursor?.id) {
        const cursorIdx = entries.findIndex((item) => item.id === c.cursor.id);
        if (cursorIdx >= 0) {
          entries = entries.slice(cursorIdx + 1);
        }
      }
    }
    for (const c of constraints) {
      if (c.type === 'limit') {
        entries = entries.slice(0, c.count);
      }
    }

    const snapshots = entries.map((e) => ({
      id: e.id,
      exists: () => true,
      data: () => structuredClone(e.data)
    }));

    return {
      docs: snapshots,
      forEach: (cb) => snapshots.forEach(cb)
    };
  };

  const createUserWithEmailAndPassword = async (_auth, email, password) => {
    if (authUsers.has(email)) {
      const err = new Error('Email already in use');
      err.code = 'auth/email-already-in-use';
      throw err;
    }
    const uid = `fb_uid_${authUsers.size + 1}`;
    const user = { uid, email, displayName: '' };
    authUsers.set(email, { user, password });
    authState.currentUser = user;
    return { user };
  };

  const signInWithEmailAndPassword = async (_auth, email, password) => {
    const rec = authUsers.get(email);
    if (!rec || rec.password !== password) {
      const err = new Error('Invalid credential');
      err.code = 'auth/invalid-credential';
      throw err;
    }
    authState.currentUser = rec.user;
    return { user: rec.user };
  };

  const updateProfile = async (user, { displayName }) => {
    user.displayName = displayName;
  };

  const signOut = async () => {
    authState.currentUser = null;
  };

  const onAuthStateChanged = (_auth, callback) => {
    authState.listeners.add(callback);
    callback(authState.currentUser);
    return () => authState.listeners.delete(callback);
  };

  return {
    docs,
    authState,
    fakeAuth,
    fakeDb,
    firestoreFns: {
      collection,
      doc,
      getDoc,
      setDoc,
      getDocs,
      query,
      where,
      orderBy,
      limit,
      startAfter
    },
    authFns: {
      signInWithEmailAndPassword,
      createUserWithEmailAndPassword,
      signOut,
      onAuthStateChanged,
      updateProfile
    }
  };
}

describe('Spark Plan Cloud Persistence Regression (Mocked Firebase SDK)', () => {
  beforeEach(() => {
    vi.resetModules();
    setupBrowserGlobals();
  });

  it('persists profile, sessions, integer adaptive levels, and all 6 preferences per UID across sign-out, reload, and role switch without demo leakage', async () => {
    const mockEnv = createMockFirebaseEnvironment({ simulateMissingCompositeIndex: true });

    vi.doMock('../src/firebase/config', () => ({
      app: { name: '[DEFAULT]' },
      auth: mockEnv.fakeAuth,
      db: mockEnv.fakeDb,
      functions: { region: 'us-central1' },
      isFirebaseConfigured: true,
      isDemoMode: false,
      firebaseInitError: null,
      hasValidFirebaseConfig: () => true
    }));
    vi.doMock('firebase/auth', () => mockEnv.authFns);
    vi.doMock('firebase/firestore', () => mockEnv.firestoreFns);

    const { AuthService } = await import('../src/firebase/auth');
    const { SessionService } = await import('../src/firebase/sessions');

    // 1. Register user 1 in Caregiver role
    const user1 = await AuthService.register('parent@luma.test', 'calm1234', 'Ananya', 'caregiver');
    expect(user1.uid).toBe('fb_uid_1');
    expect(user1.isDemo).toBe(false);
    expect(user1.role).toBe('caregiver');
    expect(user1.primaryRole).toBe('caregiver');

    // Confirm local demo records cannot mix into Firebase user data
    localStorage.setItem(
      'focusnest_sessions_fb_uid_1',
      JSON.stringify([
        { sessionId: 'demo_leak_1', gameId: 'quickTap', accuracy: 12, durationSeconds: 99 }
      ])
    );
    localStorage.setItem('focusnest_levels_fb_uid_1', JSON.stringify({ quickTap: 5 }));
    localStorage.setItem('luma_prefs_fb_uid_1', JSON.stringify({ highContrast: true }));
    localStorage.setItem('focusnest_user_role', 'child');

    // Brand-new Firebase user sees zero sessions despite localStorage demo entries
    expect(await SessionService.getUserSessions(user1.uid)).toEqual([]);
    expect(await SessionService.loadUserGameLevels(user1.uid)).toEqual({});
    expect(await SessionService.getUserPreferences(user1.uid)).toBeNull();

    // 2. Save completed sessions + adaptive level + all 6 accessibility preferences
    await SessionService.saveSession(user1.uid, {
      sessionId: 'sess_cloud_1',
      gameId: 'quickTap',
      level: 1,
      accuracy: 95,
      averageReactionTime: 420,
      durationSeconds: 45,
      score: 180,
      completionStatus: 'completed'
    });
    await SessionService.saveSession(user1.uid, {
      sessionId: 'sess_cloud_2',
      gameId: 'focusTimer',
      level: 1,
      accuracy: 100,
      averageReactionTime: null,
      durationSeconds: 60,
      score: 100,
      completionStatus: 'completed'
    });

    // Duplicate & incomplete saves are ignored
    await SessionService.saveSession(user1.uid, {
      sessionId: 'sess_cloud_1',
      gameId: 'quickTap',
      accuracy: 10,
      durationSeconds: 5
    });
    await SessionService.saveSession(user1.uid, {
      sessionId: 'sess_incomplete',
      gameId: 'quickTap',
      completionStatus: 'incomplete'
    });

    // Composite index missing on Spark -> getUserSessions(uid, 'quickTap') falls back cleanly
    const quickTapPrior = await SessionService.getUserSessions(user1.uid, 'quickTap');
    expect(quickTapPrior).toHaveLength(1);
    expect(quickTapPrior[0].sessionId).toBe('sess_cloud_1');

    // Await integer adaptive level persistence
    await SessionService.setUserGameLevel(user1.uid, 'quickTap', 2);
    expect(mockEnv.docs.get(`users/${user1.uid}/progress/quickTap`).level).toBe(2);

    // Save all 6 accessibility preference areas
    const customPrefs = {
      highContrast: true,
      fontSize: 'xl',
      visualStimulation: 'calm',
      reducedMotion: true,
      soundEnabled: false,
      volume: 0.25,
      calmTheme: 'lavender'
    };
    await SessionService.saveUserPreferences(user1.uid, customPrefs);

    // 3. Switch view role (child <-> caregiver) preserves uid and primaryRole
    const switched = await AuthService.persistViewRole(user1, 'child');
    expect(switched.uid).toBe(user1.uid);
    expect(switched.primaryRole).toBe('caregiver');
    expect(switched.role).toBe('child');

    // 4. Sign out, sign back in, and simulate full browser reload (resetModules)
    await AuthService.logout();
    expect(localStorage.getItem('focusnest_user_role')).toBeNull();

    vi.resetModules();
    vi.doMock('../src/firebase/config', () => ({
      app: { name: '[DEFAULT]' },
      auth: mockEnv.fakeAuth,
      db: mockEnv.fakeDb,
      functions: { region: 'us-central1' },
      isFirebaseConfigured: true,
      isDemoMode: false,
      firebaseInitError: null,
      hasValidFirebaseConfig: () => true
    }));
    vi.doMock('firebase/auth', () => mockEnv.authFns);
    vi.doMock('firebase/firestore', () => mockEnv.firestoreFns);

    const { AuthService: ReloadedAuth } = await import('../src/firebase/auth');
    const { SessionService: ReloadedSessions } = await import('../src/firebase/sessions');

    // Put misleading demo role in localStorage before Firebase login
    localStorage.setItem('focusnest_user_role', 'caregiver');
    const relogged = await ReloadedAuth.login('parent@luma.test', 'calm1234');
    expect(relogged.uid).toBe('fb_uid_1');
    // Role comes from Firestore profile ('child' after switch), NOT localStorage demo key
    expect(relogged.role).toBe('child');
    expect(relogged.primaryRole).toBe('caregiver');

    // Reloaded sessions, levels, and accessibility prefs match cloud records
    const reloadedSessions = await ReloadedSessions.getUserSessions(relogged.uid);
    expect(reloadedSessions).toHaveLength(2);
    expect(reloadedSessions.find((s) => s.gameId === 'focusTimer').averageReactionTime).toBeNull();

    const reloadedLevels = await ReloadedSessions.loadUserGameLevels(relogged.uid);
    expect(reloadedLevels.quickTap).toBe(2);
    expect(ReloadedSessions.getUserGameLevel(relogged.uid, 'quickTap')).toBe(2);

    const reloadedPrefs = await ReloadedSessions.getUserPreferences(relogged.uid);
    expect(reloadedPrefs).toMatchObject(customPrefs);

    // 5. Register user 2 and confirm strict UID isolation
    await ReloadedAuth.logout();
    const user2 = await ReloadedAuth.register('other@luma.test', 'calm5678', 'Sam', 'child');
    expect(user2.uid).toBe('fb_uid_2');
    expect(await ReloadedSessions.getUserSessions(user2.uid)).toEqual([]);
    expect(await ReloadedSessions.loadUserGameLevels(user2.uid)).toEqual({});
    expect(await ReloadedSessions.getUserPreferences(user2.uid)).toBeNull();

    // Cross-UID access blocked client-side before touching Firestore
    await expect(ReloadedSessions.getUserSessions(user1.uid)).rejects.toThrow(/Unauthorized/i);
  });
});

describe('Spark QA — Caregiver Analytics, Accessibility Sanitization & AI Coach Safety', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('computes real caregiver KPIs cleanly and renders empty and populated CaregiverView states', () => {
    const sampleSessions = [
      {
        sessionId: 's1',
        gameId: 'quickTap',
        level: 2,
        accuracy: 92,
        averageReactionTime: 410,
        durationSeconds: 45,
        completionStatus: 'completed',
        timestamp: new Date().toISOString()
      },
      {
        sessionId: 's2',
        gameId: 'focusTimer',
        level: 1,
        accuracy: 100,
        averageReactionTime: null,
        durationSeconds: 60,
        completionStatus: 'completed',
        timestamp: new Date().toISOString()
      }
    ];

    const filtered = filterSessionsByDateRange(sampleSessions, '7d');
    const kpis = computeCaregiverKpis(sampleSessions, filtered);
    expect(kpis.totalSessions).toBe(2);
    expect(kpis.totalActiveSeconds).toBe(105);
    expect(kpis.averageAccuracy).toBe(96);
    expect(kpis.averageReactionTime).toBe(410);

    const perGame = computeCaregiverGameAnalytics(filtered, (id) => (id === 'quickTap' ? 2 : 1));
    const quickTapRow = perGame.find((g) => g.id === 'quickTap');
    const focusTimerRow = perGame.find((g) => g.id === 'focusTimer');
    expect(quickTapRow.currentLevel).toBe(2);
    expect(focusTimerRow.avgReactionTime).toBeNull();

    const html = renderToStaticMarkup(
      React.createElement(
        AuthProvider,
        null,
        React.createElement(
          AccessibilityProvider,
          null,
          React.createElement(
            AudioProvider,
            null,
            React.createElement(CaregiverView, { onSwitchToChild: () => {} })
          )
        )
      )
    );
    expect(html).toContain('Caregiver Overview');
  });

  it('sanitizes all 6 accessibility preferences cleanly on reload', () => {
    const defaults = getDefaultPreferences();
    const restored = sanitizePreferences(
      {
        highContrast: true,
        fontSize: 'xl',
        visualStimulation: 'calm',
        reducedMotion: true,
        soundEnabled: false,
        volume: 0.65,
        calmTheme: 'sky',
        updatedAt: '2026-12-08T08:00:00Z'
      },
      defaults
    );

    expect(restored).toEqual({
      highContrast: true,
      fontSize: 'xl',
      visualStimulation: 'calm',
      reducedMotion: true,
      soundEnabled: false,
      volume: 0.65,
      calmTheme: 'sky'
    });

    const invalidFallback = sanitizePreferences(
      {
        fontSize: 'giant',
        calmTheme: 'neon',
        visualStimulation: 'strobe',
        volume: 99
      },
      defaults
    );
    expect(invalidFallback).toEqual(defaults);
  });

  it('maps undeployed Cloud Functions on Spark honestly without exposing OpenAI keys', () => {
    const err = mapCoachCallableError({ code: 'functions/not-found' });
    expect(err.code).toBe('not-found');
    expect(err.message).toContain('not deployed on this plan yet');

    const envExample = fs.readFileSync(path.resolve('.env.example'), 'utf8');
    expect(envExample).not.toMatch(/OPENAI_API_KEY|VITE_OPENAI/i);
    if (fs.existsSync(path.resolve('.env'))) {
      const localEnv = fs.readFileSync(path.resolve('.env'), 'utf8');
      expect(localEnv).not.toMatch(/OPENAI_API_KEY|VITE_OPENAI|BEGIN PRIVATE KEY|sk-[A-Za-z0-9]{10,}/i);
    }

    const sparkHtml = renderToStaticMarkup(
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
              currentUser: { uid: 'fb_spark_user', isDemo: false },
              isDemoMode: false,
              hasCompletedSessions: true,
              isCoachBackendConfigured: false,
              deterministicInsights: ['Quick Tap was practiced 2 times in the last 7 days.'],
              dateRange: '7d'
            })
          )
        )
      )
    );
    expect(sparkHtml).toContain('Generative AI Unavailable on Firebase Spark (Rule-Based Mode Active)');
    expect(sparkHtml).toContain('Rule-Based (Non-AI) answers from saved sessions');
    expect(sparkHtml).toContain('Generate Coach Insights');
    expect(sparkHtml).toContain('Ask Luma');
    expect(sparkHtml).toContain('Rule-Based Practice Summary (Non-AI)');
    expect(sparkHtml).toContain('Quick Tap was practiced 2 times in the last 7 days.');
  });

  it('generates Rule-Based (Non-AI) Coach Insights and Ask Luma answers for supported & unsupported questions from real sessions', async () => {
    const now = Date.now();
    const sessions = [
      {
        sessionId: 'real_1',
        gameId: 'quickTap',
        level: 1,
        accuracy: 80,
        averageReactionTime: 480,
        durationSeconds: 45,
        completionStatus: 'completed',
        timestamp: new Date(now - 2 * 3600 * 1000).toISOString()
      },
      {
        sessionId: 'real_2',
        gameId: 'quickTap',
        level: 2,
        accuracy: 95,
        averageReactionTime: 390,
        durationSeconds: 45,
        completionStatus: 'completed',
        timestamp: new Date(now - 3600 * 1000).toISOString()
      },
      {
        sessionId: 'real_3',
        gameId: 'focusTimer',
        level: 1,
        accuracy: 100,
        averageReactionTime: null,
        durationSeconds: 60,
        completionStatus: 'completed',
        timestamp: new Date(now - 1800 * 1000).toISOString()
      }
    ];
    const getLevelFn = (id) => (id === 'quickTap' ? 2 : 1);

    // 1. "Generate Coach Insights" handler logic (mode: 'insights')
    const insightsRes = buildSparkRuleBasedCoachResponse({
      mode: 'insights',
      sessions,
      dateRange: '7d',
      getLevelFn
    });
    expect(insightsRes.isRuleBased).toBe(true);
    expect(insightsRes.unsupportedQuestion).toBe(false);
    expect(insightsRes.explanation).toContain('Rule-Based (Non-AI) Summary');
    expect(insightsRes.explanation).toContain('3 completed sessions');
    expect(insightsRes.explanation).toContain('92% average accuracy');
    expect(insightsRes.confidenceOrDataLimitations).toContain('Rule-Based (Non-AI)');
    expect(insightsRes.recommendedGames.length).toBeGreaterThan(0);

    // 2. "Ask Luma" supported questions
    const qNext = buildSparkRuleBasedCoachResponse({
      mode: 'ask',
      question: 'Which game should we practise next?',
      sessions,
      dateRange: '7d',
      getLevelFn
    });
    expect(qNext.isRuleBased).toBe(true);
    expect(qNext.unsupportedQuestion).toBe(false);
    expect(qNext.explanation).toContain('Rule-Based (Non-AI) Answer');
    expect(qNext.recommendedGames.length).toBeGreaterThan(0);

    const qImprove = buildSparkRuleBasedCoachResponse({
      mode: 'ask',
      question: 'Which activities have shown improvement?',
      sessions,
      dateRange: '7d',
      getLevelFn
    });
    expect(qImprove.unsupportedQuestion).toBe(false);
    expect(qImprove.explanation).toContain('Quick Tap');
    expect(qImprove.explanation).toContain('+15% accuracy');

    const qConsistency = buildSparkRuleBasedCoachResponse({
      mode: 'ask',
      question: 'How has practice consistency changed this week?',
      sessions,
      dateRange: '7d',
      getLevelFn
    });
    expect(qConsistency.unsupportedQuestion).toBe(false);
    expect(qConsistency.explanation).toContain('3 session(s)');

    const qUnplayed = buildSparkRuleBasedCoachResponse({
      mode: 'ask',
      question: 'Which games have not been played recently?',
      sessions,
      dateRange: '7d',
      getLevelFn
    });
    expect(qUnplayed.unsupportedQuestion).toBe(false);
    expect(qUnplayed.explanation).toContain('6 of 8 activities have 0 completed runs');

    // 3. Unsupported / diagnostic / external questions answered honestly without fabrication
    const qDiagnostic = buildSparkRuleBasedCoachResponse({
      mode: 'ask',
      question: 'Does my child have ADHD?',
      sessions,
      dateRange: '7d',
      getLevelFn
    });
    expect(qDiagnostic.isRuleBased).toBe(true);
    expect(qDiagnostic.unsupportedQuestion).toBe(true);
    expect(qDiagnostic.explanation).toContain('non-diagnostic');
    expect(qDiagnostic.recommendedGames).toEqual([]);

    const qRandom = buildSparkRuleBasedCoachResponse({
      mode: 'ask',
      question: 'What will the weather be like tomorrow?',
      sessions,
      dateRange: '7d',
      getLevelFn
    });
    expect(qRandom.unsupportedQuestion).toBe(true);
    expect(qRandom.recommendedGames).toEqual([]);

    // 4. Empty sessions state produces zero fabricated recommendations/metrics
    const emptyInsights = buildSparkRuleBasedCoachResponse({
      mode: 'insights',
      sessions: [],
      dateRange: '7d',
      getLevelFn: () => 1
    });
    expect(emptyInsights.insufficientData).toBe(true);
    expect(emptyInsights.explanation).toContain('0 completed sessions');

    // 5. Button interaction dispatcher never invokes remote Cloud Functions in Spark mode
    const remoteSpy = vi.fn();
    const clickedInsights = await executeCoachInteraction({
      mode: 'insights',
      sessions,
      dateRange: '7d',
      getLevelFn,
      isCoachBackendConfigured: false,
      currentUser: { uid: 'fb_spark_user', isDemo: false },
      remoteRequester: remoteSpy
    });
    const clickedAsk = await executeCoachInteraction({
      mode: 'ask',
      question: 'Which game should we practise next?',
      sessions,
      dateRange: '7d',
      getLevelFn,
      isCoachBackendConfigured: false,
      currentUser: { uid: 'fb_spark_user', isDemo: false },
      remoteRequester: remoteSpy
    });
    expect(remoteSpy).not.toHaveBeenCalled();
    expect(clickedInsights.isRuleBased).toBe(true);
    expect(clickedAsk.isRuleBased).toBe(true);
    expect(clickedAsk.explanation).toContain('Rule-Based (Non-AI) Answer');
  });
});
