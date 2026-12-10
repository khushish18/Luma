import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from './config';

const LOCAL_STORAGE_USER_KEY = 'focusnest_local_user';
const LOCAL_STORAGE_DEMO_ACCOUNTS_KEY = 'luma_demo_accounts';
const LOCAL_STORAGE_ROLE_KEY = 'focusnest_user_role';
const ALLOWED_ROLES = new Set(['child', 'caregiver']);

export function normalizeRole(role) {
  return ALLOWED_ROLES.has(role) ? role : 'child';
}

export function validateCredentialsInput(email, password, isRegister = false) {
  const trimmedEmail = String(email || '').trim().toLowerCase();
  if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return { valid: false, message: 'Please enter a valid email address.' };
  }
  if (typeof password !== 'string' || password.length < 6) {
    return {
      valid: false,
      message: isRegister
        ? 'Password must be at least 6 characters long.'
        : 'Please enter your password (at least 6 characters).'
    };
  }
  return { valid: true, email: trimmedEmail };
}

export function mapFirebaseAuthError(error) {
  const code = error?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a stronger password with at least 6 characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/network-request-failed':
      return 'Unable to reach the sign-in service. Check your internet connection or use Quick Start demo mode.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/user-disabled':
      return 'This account is currently disabled.';
    case 'permission-denied':
      return 'You do not have permission to access this profile.';
    default:
      if (error?.isFriendly) return error.message;
      return 'Sign-in could not be completed right now. Please try again.';
  }
}

function createFriendlyAuthError(message, code = 'auth/validation') {
  const err = new Error(message);
  err.code = code;
  err.isFriendly = true;
  return err;
}

function readDemoAccounts() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_DEMO_ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeDemoAccounts(map) {
  localStorage.setItem(LOCAL_STORAGE_DEMO_ACCOUNTS_KEY, JSON.stringify(map));
}

async function syncUserProfileToFirestore(profile) {
  if (!isFirebaseConfigured || !db || !profile?.uid) return;
  try {
    const ref = doc(db, 'users', profile.uid);
    const snap = await getDoc(ref);
    const now = new Date().toISOString();
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: profile.uid,
        email: profile.email,
        displayName: profile.displayName,
        role: normalizeRole(profile.role),
        primaryRole: normalizeRole(profile.primaryRole || profile.role),
        createdAt: now,
        updatedAt: now
      });
    } else {
      const existing = snap.data();
      await setDoc(
        ref,
        {
          uid: existing.uid || profile.uid,
          email: profile.email || existing.email,
          displayName: profile.displayName || existing.displayName,
          role: normalizeRole(profile.role || existing.role),
          primaryRole: normalizeRole(existing.primaryRole || existing.role),
          updatedAt: now
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.warn('Firestore profile sync skipped:', err?.code || err?.message);
  }
}

async function fetchUserProfileFromFirestore(uid) {
  if (!isFirebaseConfigured || !db || !uid) return null;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    return snap.exists() ? snap.data() : null;
  } catch {
    return null;
  }
}

export const AuthService = {
  onStateChange(callback) {
    if (isFirebaseConfigured && auth) {
      return onAuthStateChanged(auth, async (user) => {
        if (user) {
          const remoteProfile = await fetchUserProfileFromFirestore(user.uid);
          const role = normalizeRole(remoteProfile?.role || 'child');
          const resolved = {
            uid: user.uid,
            email: user.email,
            displayName: remoteProfile?.displayName || user.displayName || user.email?.split('@')[0] || 'Explorer',
            role,
            primaryRole: normalizeRole(remoteProfile?.primaryRole || role),
            authMode: 'firebase',
            isDemo: false
          };
          callback(resolved);
        } else {
          // Allow explicit guest/demo session if user signed into demo explicitly, otherwise null
          const stored = localStorage.getItem(LOCAL_STORAGE_USER_KEY);
          if (stored) {
            try {
              const parsed = JSON.parse(stored);
              if (parsed?.isDemo) {
                callback(parsed);
                return;
              }
            } catch {}
          }
          callback(null);
        }
      });
    }

    const stored = localStorage.getItem(LOCAL_STORAGE_USER_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.uid) {
          callback({
            ...parsed,
            role: normalizeRole(parsed.role),
            primaryRole: normalizeRole(parsed.primaryRole || parsed.role),
            authMode: 'demo',
            isDemo: true
          });
          return () => {};
        }
      } catch {
        // Ignore malformed local user
      }
    }
    callback(null);
    return () => {};
  },

  async login(email, password) {
    const validation = validateCredentialsInput(email, password, false);
    if (!validation.valid) {
      throw createFriendlyAuthError(validation.message, 'auth/validation');
    }

    if (isFirebaseConfigured && auth) {
      try {
        const cred = await signInWithEmailAndPassword(auth, validation.email, password);
        const remoteProfile = await fetchUserProfileFromFirestore(cred.user.uid);
        const role = normalizeRole(remoteProfile?.role || 'child');
        const userObj = {
          uid: cred.user.uid,
          email: cred.user.email,
          displayName: remoteProfile?.displayName || cred.user.displayName || validation.email.split('@')[0],
          role,
          primaryRole: normalizeRole(remoteProfile?.primaryRole || role),
          authMode: 'firebase',
          isDemo: false
        };
        await syncUserProfileToFirestore(userObj);
        return userObj;
      } catch (err) {
        throw createFriendlyAuthError(mapFirebaseAuthError(err), err?.code || 'auth/error');
      }
    }

    // Local Demo login with credential verification for registered demo accounts
    const accounts = readDemoAccounts();
    const existing = accounts[validation.email];
    if (existing) {
      if (existing.password !== password) {
        throw createFriendlyAuthError(
          'Incorrect email or password. Please check your details and try again.',
          'auth/invalid-credential'
        );
      }
      const user = {
        uid: existing.uid,
        email: existing.email,
        displayName: existing.displayName,
        role: normalizeRole(existing.role),
        primaryRole: normalizeRole(existing.primaryRole || existing.role),
        authMode: 'demo',
        isDemo: true
      };
      localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(user));
      localStorage.setItem(LOCAL_STORAGE_ROLE_KEY, user.role);
      return user;
    }

    // Create deterministic local demo user on first sign-in in demo mode
    const uid =
      'demo_user_' +
      Math.abs(validation.email.split('').reduce((a, b) => (a << 5) - a + b.charCodeAt(0), 0));
    const user = {
      uid,
      email: validation.email,
      displayName: validation.email.split('@')[0],
      role: 'child',
      primaryRole: 'child',
      authMode: 'demo',
      isDemo: true
    };
    accounts[validation.email] = { ...user, password };
    writeDemoAccounts(accounts);
    localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(user));
    localStorage.setItem(LOCAL_STORAGE_ROLE_KEY, user.role);
    return user;
  },

  async register(email, password, displayName = '', role = 'child') {
    const validation = validateCredentialsInput(email, password, true);
    if (!validation.valid) {
      throw createFriendlyAuthError(validation.message, 'auth/validation');
    }

    const safeRole = normalizeRole(role);
    const cleanName = String(displayName || '').trim() || validation.email.split('@')[0];

    if (isFirebaseConfigured && auth) {
      try {
        const cred = await createUserWithEmailAndPassword(auth, validation.email, password);
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
        const userObj = {
          uid: cred.user.uid,
          email: cred.user.email,
          displayName: cleanName,
          role: safeRole,
          primaryRole: safeRole,
          authMode: 'firebase',
          isDemo: false
        };
        await syncUserProfileToFirestore(userObj);
        return userObj;
      } catch (err) {
        throw createFriendlyAuthError(mapFirebaseAuthError(err), err?.code || 'auth/error');
      }
    }

    const accounts = readDemoAccounts();
    if (accounts[validation.email]) {
      throw createFriendlyAuthError(
        'An account with this email already exists. Try signing in instead.',
        'auth/email-already-in-use'
      );
    }

    const uid =
      'demo_user_' +
      Math.abs(validation.email.split('').reduce((a, b) => (a << 5) - a + b.charCodeAt(0), 0)) +
      '_' +
      Date.now().toString(36);
    const user = {
      uid,
      email: validation.email,
      displayName: cleanName,
      role: safeRole,
      primaryRole: safeRole,
      authMode: 'demo',
      isDemo: true
    };
    accounts[validation.email] = { ...user, password };
    writeDemoAccounts(accounts);
    localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(user));
    localStorage.setItem(LOCAL_STORAGE_ROLE_KEY, safeRole);
    return user;
  },

  async guestLogin(name = 'Young Explorer', role = 'child') {
    const safeRole = normalizeRole(role);
    const user = {
      uid: 'guest_' + Math.random().toString(36).substring(2, 9),
      email: 'guest@focusnest.local',
      displayName: String(name || 'Young Explorer').trim() || 'Young Explorer',
      role: safeRole,
      primaryRole: safeRole,
      authMode: 'demo',
      isDemo: true
    };
    localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(user));
    localStorage.setItem(LOCAL_STORAGE_ROLE_KEY, safeRole);
    return user;
  },

  async persistViewRole(currentUser, newRole) {
    if (!currentUser?.uid) return null;
    const safeRole = normalizeRole(newRole);
    const updated = {
      ...currentUser,
      role: safeRole
    };

    if (updated.isDemo) {
      localStorage.setItem(LOCAL_STORAGE_ROLE_KEY, safeRole);
      localStorage.setItem(LOCAL_STORAGE_USER_KEY, JSON.stringify(updated));
    } else if (isFirebaseConfigured && db) {
      await syncUserProfileToFirestore(updated);
    }
    return updated;
  },

  async logout() {
    if (isFirebaseConfigured && auth) {
      try {
        await firebaseSignOut(auth);
      } catch (err) {
        console.warn('Firebase sign-out notice:', err?.code || err?.message);
      }
    }
    localStorage.removeItem(LOCAL_STORAGE_USER_KEY);
    localStorage.removeItem(LOCAL_STORAGE_ROLE_KEY);
    return true;
  }
};
