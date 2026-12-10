import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from './context/AuthContext';
import { OutboxSyncProvider } from './context/OutboxSyncContext';
import { Navbar } from './components/Navbar';
import { ChildView } from './dashboard/ChildView';
import { LazyBoundary, lazyComponent } from './components/LazyBoundary';
import { SettingsModal } from './components/SettingsModal';
import { ConsentModal } from './vision/ConsentModal';
import { AuthScreen } from './components/AuthScreen';
import { FacePresenceTracker } from './vision/facePresence';

const CaregiverView = lazyComponent(() => import('./dashboard/CaregiverView'), 'CaregiverView');

function AppContent() {
  const { currentUser, loading } = useAuth();
  const [activeView, setActiveView] = useState('child');
  const [childSection, setChildSection] = useState('home');
  const [navNonce, setNavNonce] = useState(0);
  const [todayStats, setTodayStats] = useState({ todayDone: 0, dailyGoal: 3 });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isConsentOpen, setIsConsentOpen] = useState(false);

  // Camera is strictly OFF by default and never auto-started on load, login, or game launch
  const [webcamEnabled, setWebcamEnabled] = useState(false);
  const [webcamError, setWebcamError] = useState('');

  const visionTrackerRef = useRef(null);

  const stopCamera = useCallback(() => {
    if (visionTrackerRef.current) {
      visionTrackerRef.current.stop();
      visionTrackerRef.current = null;
    }
    setWebcamEnabled(false);
  }, []);

  useEffect(() => {
    if (currentUser?.role) {
      setActiveView(currentUser.role);
    }
  }, [currentUser]);

  // Stop active camera stream immediately on sign-out, account switch, or unmount
  useEffect(() => {
    stopCamera();
    setWebcamError('');
    return () => {
      stopCamera();
    };
  }, [currentUser?.uid, stopCamera]);

  const handleToggleConsent = async (granted) => {
    if (!granted) {
      stopCamera();
      setWebcamError('');
      return { ok: true };
    }

    if (!currentUser) {
      return { ok: false, message: 'Please sign in before enabling camera presence.' };
    }

    stopCamera();
    setWebcamError('');
    const tracker = new FacePresenceTracker(() => {
      // Presence stays in-memory only; no images or biometrics stored
    });
    const result = await tracker.start();
    if (result?.ok) {
      visionTrackerRef.current = tracker;
      setWebcamEnabled(true);
      return { ok: true };
    }

    tracker.stop();
    visionTrackerRef.current = null;
    setWebcamEnabled(false);
    setWebcamError(
      result?.message ||
        'Camera permission was declined or unavailable. Luma activities continue normally.'
    );
    return result;
  };

  const handleSelectChildSection = useCallback((sectionId) => {
    setChildSection(sectionId);
    setNavNonce((n) => n + 1);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-luma-cream flex items-center justify-center">
        <div className="text-center space-y-3" role="status" aria-live="polite">
          <div className="w-10 h-10 border-4 border-luma-green border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-luma-navy-muted font-semibold">Loading Luma...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen />;
  }

  return (
    <div className="min-h-screen bg-luma-cream text-luma-navy flex flex-col overflow-x-hidden transition-colors selection:bg-luma-yellow/60">
      <Navbar
        onOpenSettings={() => setIsSettingsOpen(true)}
        activeView={activeView}
        setActiveView={setActiveView}
        childSection={childSection}
        onSelectChildSection={handleSelectChildSection}
        todayDone={todayStats.todayDone}
        dailyGoal={todayStats.dailyGoal}
        isCameraActive={webcamEnabled}
        onStopCamera={() => handleToggleConsent(false)}
      />

      <main className="flex-1">
        {activeView === 'child' ? (
          <ChildView
            activeSection={childSection}
            navNonce={navNonce}
            onChangeSection={handleSelectChildSection}
            onTodayStatsChange={setTodayStats}
          />
        ) : (
          <LazyBoundary
            boundaryKey="caregiver-view"
            loadingTitle="Opening Caregiver Studio..."
            loadingMessage="Preparing analytics, charts, and insights."
            errorTitle="Could not load Caregiver Overview right now"
            onBack={() => setActiveView('child')}
            backLabel="Back to Child Studio"
          >
            <CaregiverView onSwitchToChild={() => setActiveView('child')} />
          </LazyBoundary>
        )}
      </main>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onOpenConsent={() => setIsConsentOpen(true)}
        isCameraActive={webcamEnabled}
        onStopCamera={() => handleToggleConsent(false)}
      />

      <ConsentModal
        isOpen={isConsentOpen}
        onClose={() => setIsConsentOpen(false)}
        isEnabled={webcamEnabled}
        errorMessage={webcamError}
        onToggleConsent={handleToggleConsent}
      />
    </div>
  );
}

export function App() {
  return (
    <OutboxSyncProvider>
      <AppContent />
    </OutboxSyncProvider>
  );
}

export default App;
