import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  AccessibilityProvider,
  getDefaultPreferences
} from '../src/context/AccessibilityContext';
import { AudioProvider } from '../src/context/AudioContext';
import { AuthProvider } from '../src/context/AuthContext';
import { SettingsModal } from '../src/components/SettingsModal';
import { ConsentModal } from '../src/vision/ConsentModal';
import { Navbar } from '../src/components/Navbar';
import { AuthScreen } from '../src/components/AuthScreen';
import { FacePresenceTracker } from '../src/vision/facePresence';
import { soundSynth } from '../src/engine/soundSynth';
import { SessionService } from '../src/firebase/sessions';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear()
  };
}

function setupBrowserGlobals({ prefersReduced = false } = {}) {
  const classes = new Set();
  const attrs = new Map();

  globalThis.localStorage = createMemoryStorage();
  globalThis.window = {
    matchMedia: () => ({ matches: prefersReduced }),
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
    },
    getElementById: () => null,
    createElement: () => ({
      srcObject: null,
      playsInline: false,
      muted: false,
      videoWidth: 320,
      videoHeight: 240,
      play: async () => {}
    }),
    addEventListener: () => {},
    removeEventListener: () => {}
  };

  return { classes, attrs };
}

function renderModalTree(element) {
  return renderToStaticMarkup(
    React.createElement(
      AuthProvider,
      null,
      React.createElement(
        AccessibilityProvider,
        null,
        React.createElement(AudioProvider, null, element)
      )
    )
  );
}

describe('Sensory Preferences, Reduced Motion & User Isolation', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('respects OS prefers-reduced-motion in defaults and resets cleanly', () => {
    setupBrowserGlobals({ prefersReduced: false });
    expect(getDefaultPreferences().reducedMotion).toBe(false);
    expect(getDefaultPreferences().visualStimulation).toBe('standard');
    expect(getDefaultPreferences().highContrast).toBe(false);

    setupBrowserGlobals({ prefersReduced: true });
    expect(getDefaultPreferences().reducedMotion).toBe(true);
  });

  it('isolates saved sensory preferences between distinct users', async () => {
    await SessionService.saveUserPreferences('child_u1', {
      reducedMotion: true,
      highContrast: true,
      visualStimulation: 'calm',
      soundEnabled: false,
      volume: 0.25,
      fontSize: 'xl',
      calmTheme: 'lavender'
    });

    await SessionService.saveUserPreferences('child_u2', {
      reducedMotion: false,
      highContrast: false,
      visualStimulation: 'standard',
      soundEnabled: true,
      volume: 0.6,
      fontSize: 'normal',
      calmTheme: 'sage'
    });

    const u1 = await SessionService.getUserPreferences('child_u1');
    const u2 = await SessionService.getUserPreferences('child_u2');
    const fresh = await SessionService.getUserPreferences('child_u3');

    expect(u1.reducedMotion).toBe(true);
    expect(u1.highContrast).toBe(true);
    expect(u1.visualStimulation).toBe('calm');
    expect(u2.reducedMotion).toBe(false);
    expect(u2.highContrast).toBe(false);
    expect(fresh).toBeNull();
  });

  it('updates audio synthesizer mute and clamped volume state', () => {
    soundSynth.setMuted(true);
    expect(soundSynth.isMuted).toBe(true);
    soundSynth.setVolume(0.75);
    expect(soundSynth.masterVolume).toBe(0.75);
    soundSynth.setMuted(false);
    expect(soundSynth.isMuted).toBe(false);
  });
});

describe('Webcam Privacy, Explicit Consent, Error Resilience & Cleanup', () => {
  const originalNav = globalThis.navigator;

  beforeEach(() => {
    setupBrowserGlobals();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNav,
      configurable: true,
      writable: true
    });
  });

  it('keeps camera off by default and only calls getUserMedia on explicit start(), stopping all tracks on stop()', async () => {
    const stopTrackSpy = vi.fn();
    const getUserMediaSpy = vi.fn().mockResolvedValue({
      getTracks: () => [{ stop: stopTrackSpy, readyState: 'live' }],
      getVideoTracks: () => [{ readyState: 'live' }]
    });

    Object.defineProperty(globalThis, 'navigator', {
      value: { mediaDevices: { getUserMedia: getUserMediaSpy } },
      configurable: true,
      writable: true
    });

    const tracker = new FacePresenceTracker(() => {});
    expect(tracker.isActive).toBe(false);
    expect(getUserMediaSpy).not.toHaveBeenCalled();

    const result = await tracker.start();
    expect(result.ok).toBe(true);
    expect(getUserMediaSpy).toHaveBeenCalledTimes(1);
    expect(tracker.isActive).toBe(true);

    tracker.stop();
    expect(tracker.isActive).toBe(false);
    expect(stopTrackSpy).toHaveBeenCalledTimes(1);
    expect(tracker.stream).toBeNull();
  });

  it('handles denied permission and unavailable camera devices cleanly without crashing', async () => {
    const deniedErr = new Error('Permission denied');
    deniedErr.name = 'NotAllowedError';
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        mediaDevices: {
          getUserMedia: vi.fn().mockRejectedValue(deniedErr)
        }
      },
      configurable: true,
      writable: true
    });

    const trackerDenied = new FacePresenceTracker(() => {});
    const resDenied = await trackerDenied.start();
    expect(resDenied.ok).toBe(false);
    expect(resDenied.reason).toBe('denied');
    expect(resDenied.message).toContain('declined');

    Object.defineProperty(globalThis, 'navigator', {
      value: {},
      configurable: true,
      writable: true
    });
    const trackerUnavailable = new FacePresenceTracker(() => {});
    const resUnavailable = await trackerUnavailable.start();
    expect(resUnavailable.ok).toBe(false);
    expect(resUnavailable.reason).toBe('unavailable');
    expect(resUnavailable.message).toContain('continue normally');
  });
});

describe('Accessible Dialogs, Controls, Camera Indicator & Privacy Messaging', () => {
  beforeEach(() => {
    setupBrowserGlobals();
  });

  it('renders SettingsModal and ConsentModal with proper ARIA roles, sensory controls, and privacy notices', () => {
    const settingsHtml = renderModalTree(
      React.createElement(SettingsModal, {
        isOpen: true,
        onClose: () => {},
        onOpenConsent: () => {},
        isCameraActive: false,
        onStopCamera: () => {}
      })
    );

    expect(settingsHtml).toContain('role="dialog"');
    expect(settingsHtml).toContain('aria-modal="true"');
    expect(settingsHtml).toContain('role="switch"');
    expect(settingsHtml).toContain('aria-label="Sound effects volume"');
    expect(settingsHtml).toContain('Visual Stimulation');
    expect(settingsHtml).toContain('High-Contrast Mode');
    expect(settingsHtml).toContain('Restore Defaults');
    expect(settingsHtml).toContain('How Your Privacy Works in Luma');
    expect(settingsHtml).toContain('Off by Default');

    const consentHtml = renderModalTree(
      React.createElement(ConsentModal, {
        isOpen: true,
        onClose: () => {},
        isEnabled: false,
        errorMessage: '',
        onToggleConsent: async () => ({ ok: true })
      })
    );

    expect(consentHtml).toContain('role="dialog"');
    expect(consentHtml).toContain('No Recording or Uploads');
    expect(consentHtml).toContain('No Face ID or Biometrics');
    expect(consentHtml).toContain('never diagnoses ADHD');
  });

  it('renders Stop Camera indicator in Navbar only when camera is active and associates AuthScreen labels', () => {
    const navbarOffHtml = renderModalTree(
      React.createElement(Navbar, {
        onOpenSettings: () => {},
        activeView: 'child',
        setActiveView: () => {},
        childSection: 'home',
        onSelectChildSection: () => {},
        isCameraActive: false,
        onStopCamera: () => {}
      })
    );
    expect(navbarOffHtml).not.toContain('Stop Camera');

    const navbarOnHtml = renderModalTree(
      React.createElement(Navbar, {
        onOpenSettings: () => {},
        activeView: 'child',
        setActiveView: () => {},
        childSection: 'home',
        onSelectChildSection: () => {},
        isCameraActive: true,
        onStopCamera: () => {}
      })
    );
    expect(navbarOnHtml).toContain('Camera On');
    expect(navbarOnHtml).toContain('Stop Camera');

    const authHtml = renderModalTree(React.createElement(AuthScreen));
    expect(authHtml).toContain('for="auth-email"');
    expect(authHtml).toContain('id="auth-email"');
    expect(authHtml).toContain('for="auth-password"');
  });
});
