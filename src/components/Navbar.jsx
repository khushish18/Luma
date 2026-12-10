import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useAccessibility } from '../context/AccessibilityContext';
import { ThemeSelector } from './ThemeSelector';
import {
  Home,
  Gamepad2,
  BarChart2,
  Trophy,
  Users,
  Bell,
  Volume2,
  VolumeX,
  Settings,
  ChevronDown,
  LogOut,
  ArrowLeft,
  Video,
  VideoOff
} from 'lucide-react';

function NavbarLeafLogo({ className = 'w-7 h-7' }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <path
        d="M23.5 6.5C15.8 6.8 9.2 12.1 8.5 21.8C8.4 23 9.3 23.9 10.5 23.7C19.6 22.3 24.4 15.9 23.5 6.5Z"
        fill="#FFF7DC"
        stroke="#ECC244"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M11.2 21.2C14.2 17.6 17.5 14.3 21.1 10.7"
        stroke="#ECC244"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

const CHILD_NAV_ITEMS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'games', label: 'Activities', icon: Gamepad2 },
  { id: 'progress', label: 'Progress', icon: BarChart2 },
  { id: 'rewards', label: 'Rewards', icon: Trophy },
];

export function Navbar({
  onOpenSettings,
  activeView,
  setActiveView,
  childSection = 'home',
  onSelectChildSection,
  todayDone = 0,
  dailyGoal = 3,
  isCameraActive = false,
  onStopCamera
}) {
  const { currentUser, switchRole, logout } = useAuth();
  const { soundEnabled, setSoundEnabled } = useAccessibility();

  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setIsNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const displayName = currentUser?.displayName || 'Young Explorer';
  const avatarInitial = displayName.trim().charAt(0).toUpperCase() || 'Y';

  const handleNavClick = (sectionId) => {
    if (activeView !== 'child') {
      setActiveView('child');
      switchRole('child');
    }
    if (onSelectChildSection) {
      onSelectChildSection(sectionId);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#EAE5F6] pr-card pr-border">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Left: Brand Logo + Theme Switch + Primary Navigation */}
        <div className="flex items-center gap-4 sm:gap-6 xl:gap-8 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3 flex-shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className="flex items-center gap-2 text-left group flex-shrink-0 rounded-xl py-1"
            >
              <NavbarLeafLogo className="w-7 h-7 transition-transform duration-200 group-hover:scale-105 motion-reduce:transition-none" />
              <span className="font-display font-bold text-2xl text-[#1D1E42] tracking-tight pr-text-main">
                Luma
              </span>
            </button>
            <ThemeSelector variant="switch" />
          </div>

          {currentUser && activeView === 'child' && (
            <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1.5">
              {CHILD_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = childSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-colors ${
                      isActive
                        ? 'bg-[#ECE6FB] text-[#4C2F96] pr-highlight pr-text-main'
                        : 'text-[#4D5270] hover:text-[#1D1E42] hover:bg-[#F5F2FC] pr-text-muted pr-nav-item'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {currentUser && activeView === 'caregiver' && (
            <span className="hidden md:inline-flex items-center px-4 py-1.5 rounded-full bg-[#ECE6FB] text-xs font-bold uppercase tracking-wider text-[#4C2F96] pr-highlight pr-text-main">
              Caregiver Analytics
            </span>
          )}
        </div>

        {/* Right: Camera Active Indicator, Caregiver Pill, Notifications, Profile Dropdown */}
        <div className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0">
          {isCameraActive && onStopCamera && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-luma-peach-soft border border-luma-coral/50 text-xs font-bold text-luma-navy"
            >
              <span className="w-2 h-2 rounded-full bg-luma-coral animate-pulse" aria-hidden="true" />
              <Video className="w-3.5 h-3.5 text-luma-coral" aria-hidden="true" />
              <span className="hidden md:inline">Camera On</span>
              <button
                type="button"
                onClick={onStopCamera}
                aria-label="Stop Camera"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-luma-coral text-white hover:bg-luma-coral-hover text-[11px] font-bold transition-colors"
              >
                <VideoOff className="w-3 h-3" aria-hidden="true" />
                <span className="sm:hidden">Stop</span>
                <span className="hidden sm:inline">Stop Camera</span>
              </button>
            </div>
          )}

          {currentUser && (
            <button
              type="button"
              onClick={() => {
                const next = activeView === 'child' ? 'caregiver' : 'child';
                setActiveView(next);
                switchRole(next);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-bold text-[#1D1E42] bg-white border border-[#E4DFF2] hover:border-[#53359B]/40 hover:bg-[#FAF8FE] shadow-sm transition-colors pr-btn-secondary"
            >
              {activeView === 'child' ? (
                <>
                  <Users className="w-4 h-4 text-[#4E388E] pr-text-accent" />
                  <span>Caregiver</span>
                </>
              ) : (
                <>
                  <ArrowLeft className="w-4 h-4 text-[#4E388E] pr-text-accent" />
                  <span>Child Mode</span>
                </>
              )}
            </button>
          )}

          {/* Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setIsNotifOpen((v) => !v);
                setIsProfileOpen(false);
              }}
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-full border border-[#E4DFF2] bg-white hover:bg-[#FAF8FE] flex items-center justify-center text-[#4D5270] transition-colors pr-btn-secondary"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {todayDone < dailyGoal && (
                <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-luma-coral" />
              )}
            </button>

            {isNotifOpen && (
              <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-[#E4DFF2] shadow-luma-float p-4 z-50 space-y-2.5 pr-card pr-border">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#5C607D] pr-text-muted">
                  Studio Notes
                </p>
                <div className="p-3 rounded-xl bg-[#F6F4FD] text-xs text-[#1D1E42] space-y-1 pr-surface pr-text-main">
                  <p className="font-bold text-[#4C2F96] pr-text-accent">Today&apos;s Goal</p>
                  <p className="text-[#4D5270] pr-text-muted">
                    {todayDone >= dailyGoal
                      ? 'All 3 daily missions complete—great focus!'
                      : `Complete ${dailyGoal - todayDone} more activity to finish today's goal.`}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Child Profile Pill & Dropdown */}
          {currentUser && (
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setIsProfileOpen((v) => !v);
                  setIsNotifOpen(false);
                }}
                aria-expanded={isProfileOpen}
                className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white border border-[#E4DFF2] hover:border-[#53359B]/40 hover:bg-[#FAF8FE] shadow-sm transition-colors pr-btn-secondary"
              >
                <span className="w-7 h-7 rounded-full bg-[#E5DCFA] text-[#4C2F96] text-xs font-extrabold flex items-center justify-center border border-[#D4C7F7] pr-highlight pr-text-main pr-border">
                  {avatarInitial}
                </span>
                <span className="hidden sm:inline text-xs sm:text-sm font-bold text-[#1D1E42] max-w-[115px] truncate pr-text-main">
                  {displayName}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#5C607D] pr-text-muted" />
              </button>

              {isProfileOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-[#E4DFF2] shadow-luma-float p-2 z-50 space-y-1 pr-card pr-border">
                  <div className="px-3 py-2 border-b border-[#EAE5F6] pr-border">
                    <p className="text-xs font-bold text-[#1D1E42] truncate pr-text-main">{displayName}</p>
                    <p className="text-[11px] text-[#5C607D] capitalize pr-text-muted">{activeView} mode</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled(!soundEnabled)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-[#1D1E42] hover:bg-[#F5F2FC] transition-colors pr-text-main pr-nav-item"
                  >
                    <span className="flex items-center gap-2">
                      {soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 text-[#4E388E] pr-text-accent" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-[#7C839E] pr-text-muted" />
                      )}
                      <span>Gentle Sounds</span>
                    </span>
                    <span className="text-[11px] font-bold text-[#4C2F96] pr-text-accent">
                      {soundEnabled ? 'On' : 'Off'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-[#1D1E42] hover:bg-[#F5F2FC] transition-colors pr-text-main pr-nav-item"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#4E388E] pr-text-accent" />
                    <span>Sensory &amp; Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsProfileOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-luma-coral hover:bg-coralsoft-50 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Top Nav Pills */}
      {currentUser && activeView === 'child' && (
        <nav
          aria-label="Mobile primary navigation"
          className="md:hidden border-t border-[#EAE5F6] px-4 py-2 flex items-center justify-between gap-1 overflow-x-auto bg-white pr-card pr-border"
        >
          {CHILD_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = childSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-[#ECE6FB] text-[#4C2F96] pr-highlight pr-text-main'
                    : 'text-[#4D5270] pr-text-muted'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
