import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  AuthService,
  normalizeRole,
  validateCredentialsInput,
  mapFirebaseAuthError
} from '../src/firebase/auth';
import { hasValidFirebaseConfig, isDemoMode } from '../src/firebase/config';
import {
  SessionService,
  isDemoStorageUser,
  mapFirestoreError
} from '../src/firebase/sessions';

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
}

describe('Firebase Config, Demo Detection & Environment Safety', () => {
  it('treats missing or placeholder values as Demo Mode cleanly', () => {
    expect(isDemoMode).toBe(true);
    expect(hasValidFirebaseConfig({})).toBe(false);
    expect(
      hasValidFirebaseConfig({
        apiKey: 'AIzaSyDemoDummyKeyForFocusNestLocalTesting',
        authDomain: 'focusnest-demo.firebaseapp.com',
        projectId: 'focusnest-demo',
        appId: '1:1234567890:web:abc'
      })
    ).toBe(false);
    expect(
      hasValidFirebaseConfig({
        apiKey: 'your_firebase_web_api_key',
        authDomain: 'your_project_id.firebaseapp.com',
        projectId: 'your_project_id',
        appId: 'your_firebase_web_app_id'
      })
    ).toBe(false);
    expect(
      hasValidFirebaseConfig({
        apiKey: 'AIzaSyRealPublicBrowserKeyExample12345',
        authDomain: 'luma-prod.firebaseapp.com',
        projectId: 'luma-prod',
        appId: '1:99887766:web:abc123'
      })
    ).toBe(true);
  });

  it('includes placeholder .env.example and excludes .env and service account secrets in .gitignore', () => {
    const envExample = fs.readFileSync(path.resolve('.env.example'), 'utf8');
    expect(envExample).toContain('VITE_FIREBASE_API_KEY=');
    expect(envExample).not.toMatch(/AIza[0-9A-Za-z-_]{25,}/);
    expect(envExample).not.toContain('PRIVATE KEY');

    const gitignore = fs.readFileSync(path.resolve('.gitignore'), 'utf8');
    expect(gitignore).toContain('.env');
    expect(gitignore).toContain('!.env.example');
    expect(gitignore).toContain('*service-account*.json');
  });
});

describe('Authentication Validation, Role Ownership & Error Handling', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('validates email and password strength and maps Firebase auth errors to friendly messages', () => {
    expect(validateCredentialsInput('bad-email', '123456').valid).toBe(false);
    expect(validateCredentialsInput('user@example.com', '123').valid).toBe(false);
    expect(validateCredentialsInput('User@Example.com ', 'secret123').email).toBe('user@example.com');

    expect(mapFirebaseAuthError({ code: 'auth/invalid-credential' })).toContain(
      'Incorrect email or password'
    );
    expect(mapFirebaseAuthError({ code: 'auth/email-already-in-use' })).toContain(
      'already exists'
    );
    expect(mapFirebaseAuthError({ code: 'auth/weak-password' })).toContain('6 characters');
    expect(mapFirebaseAuthError({ code: 'auth/network-request-failed' })).toContain(
      'internet connection'
    );
    expect(mapFirebaseAuthError({ code: 'permission-denied' })).toContain('permission');
  });

  it('registers, prevents duplicate email, verifies password, restores auth state, and signs out', async () => {
    const registered = await AuthService.register(
      'leo@example.com',
      'calm1234',
      'Leo',
      'child'
    );
    expect(registered.uid).toBeTruthy();
    expect(registered.role).toBe('child');
    expect(registered.primaryRole).toBe('child');

    // Duplicate email rejected
    await expect(
      AuthService.register('leo@example.com', 'calm1234', 'Leo', 'child')
    ).rejects.toThrow(/already exists/i);

    // Wrong password rejected
    await AuthService.logout();
    await expect(AuthService.login('leo@example.com', 'wrongpass')).rejects.toThrow(
      /Incorrect email or password/i
    );

    // Correct login succeeds and restores via onStateChange
    const loggedIn = await AuthService.login('leo@example.com', 'calm1234');
    expect(loggedIn.uid).toBe(registered.uid);

    let restoredUser = null;
    AuthService.onStateChange((u) => {
      restoredUser = u;
    });
    expect(restoredUser?.uid).toBe(registered.uid);

    await AuthService.logout();
    let afterLogout = 'not-null';
    AuthService.onStateChange((u) => {
      afterLogout = u;
    });
    expect(afterLogout).toBeNull();
  });

  it('normalizes roles and ensures role switching keeps UID and primaryRole immutable', async () => {
    expect(normalizeRole('admin')).toBe('child');
    expect(normalizeRole('caregiver')).toBe('caregiver');

    const childUser = await AuthService.register(
      'maya@example.com',
      'pass1234',
      'Maya',
      'child'
    );
    const switched = await AuthService.persistViewRole(childUser, 'caregiver');
    expect(switched.uid).toBe(childUser.uid);
    expect(switched.primaryRole).toBe('child');
    expect(switched.role).toBe('caregiver');
  });
});

describe('Firestore Security Rules, Isolation & Demo Fallback Integrity', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('enforces strict least-privilege owner checks in firestore.rules', () => {
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('request.auth != null');
    expect(rules).toContain('request.auth.uid == userId');
    expect(rules).toContain('request.resource.data.uid == userId');
    expect(rules).toContain('request.resource.data.uid == resource.data.uid');
    expect(rules).toContain('request.resource.data.primaryRole == resource.data.primaryRole');
    expect(rules).toContain("request.resource.data.completionStatus == 'completed'");
    expect(rules).toContain('request.resource.data.accuracy is number');
    expect(rules).toContain('request.resource.data.level is int');
    expect(rules).toContain('match /_rateLimits/{limitId}');
    expect(rules).toContain('allow update, delete: if false;');
    expect(rules).toContain('allow read, write: if false;');
  });

  it('preserves user isolation, prevents duplicate saves, preserves existing local data, and maps Firestore errors', async () => {
    expect(isDemoStorageUser('guest_abc')).toBe(true);
    expect(mapFirestoreError({ code: 'permission-denied' }, 'fallback')).toContain('Access denied');
    expect(mapFirestoreError({ code: 'unavailable' }, 'fallback')).toContain('unreachable');

    // Pre-existing local demo user data remains untouched
    await SessionService.saveSession('demo_existing', {
      sessionId: 'sess_keep_1',
      gameId: 'quickTap',
      accuracy: 91,
      duration: 40
    });

    // Save duplicate sessionId -> ignored
    await SessionService.saveSession('demo_existing', {
      sessionId: 'sess_keep_1',
      gameId: 'quickTap',
      accuracy: 91,
      duration: 40
    });

    // Save for another user -> strictly isolated
    await SessionService.saveSession('demo_other', {
      sessionId: 'sess_other_1',
      gameId: 'calmMaze',
      accuracy: 100,
      duration: 30
    });

    // Save preferences per user
    await SessionService.saveUserPreferences('demo_existing', { reducedMotion: true });
    const prefsExisting = await SessionService.getUserPreferences('demo_existing');
    const prefsOther = await SessionService.getUserPreferences('demo_other');
    expect(prefsExisting).toEqual({ reducedMotion: true });
    expect(prefsOther).toBeNull();

    const existingSessions = await SessionService.getUserSessions('demo_existing');
    const otherSessions = await SessionService.getUserSessions('demo_other');
    expect(existingSessions).toHaveLength(1);
    expect(otherSessions).toHaveLength(1);
    expect(existingSessions[0].gameId).toBe('quickTap');
    expect(otherSessions[0].gameId).toBe('calmMaze');
  });
});
