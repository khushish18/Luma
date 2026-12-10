import { initializeApp, getApps } from 'firebase/app';
import { getAuth, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';

function isConfiguredValue(value, placeholderPrefix) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !value.startsWith(placeholderPrefix) &&
    !value.startsWith('your_')
  );
}

const rawConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
};

export function hasValidFirebaseConfig(cfg = rawConfig) {
  return (
    isConfiguredValue(cfg.apiKey, 'AIzaSyDemo') &&
    isConfiguredValue(cfg.authDomain, 'focusnest-demo') &&
    isConfiguredValue(cfg.projectId, 'focusnest-demo') &&
    isConfiguredValue(cfg.appId, '1:1234567890')
  );
}

let app = null;
let auth = null;
let db = null;
let functions = null;
let isFirebaseConfigured = false;
let firebaseInitError = null;

try {
  if (hasValidFirebaseConfig(rawConfig)) {
    app = getApps().length === 0 ? initializeApp(rawConfig) : getApps()[0];
    auth = getAuth(app);
    db = getFirestore(app);
    functions = getFunctions(app, 'us-central1');
    isFirebaseConfigured = true;

    if (typeof window !== 'undefined' && auth) {
      setPersistence(auth, browserLocalPersistence).catch((err) => {
        console.warn('Auth persistence setup notice:', err?.code || err?.message);
      });
    }
  }
} catch (e) {
  firebaseInitError = 'Cloud services could not be initialized. Local demo mode remains available.';
  console.warn('Firebase initialization failed cleanly:', e?.code || e?.message);
}

const isDemoMode = !isFirebaseConfigured;

export { app, auth, db, functions, isFirebaseConfigured, isDemoMode, firebaseInitError };
