import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Button } from './Button';
import { ThemeSelector } from './ThemeSelector';
import {
  ShieldCheck,
  Target,
  Brain,
  CalendarCheck,
  LayoutGrid,
  Users,
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  Cloud,
  HardDrive
} from 'lucide-react';

function AuthLeafLogo({ className = 'w-7 h-7' }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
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

export function AuthScreen() {
  const { login, register, guestLogin, isDemoMode } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState('child');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isRegister) {
        await register(email, password, displayName, role);
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err.message || 'Sign-in error. Try quick start below.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestDemo = async (demoRole) => {
    setError('');
    setSubmitting(true);
    try {
      await guestLogin(demoRole === 'child' ? 'Young Explorer' : 'Caring Parent', demoRole);
    } catch (err) {
      setError(err.message || 'Unable to start guest demo mode.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#F3F1FC] via-[#FAF7F2] to-[#F7F1FA] flex flex-col justify-center items-center px-4 py-8 sm:py-12 selection:bg-[#E9DFFF] pr-page-bg">
      {/* Subtle Pastel Corner Shapes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-[#DCD4F9]/70 blur-2xl pr-blob-primary"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-20 w-80 h-80 rounded-full bg-[#E3DCFA]/75 blur-2xl pr-blob-primary"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 right-0 w-72 h-72 rounded-full bg-[#FDE6BD]/75 blur-2xl pr-blob-secondary"
      />

      <div className="relative z-10 max-w-[500px] w-full bg-white rounded-[30px] p-6 sm:p-9 border border-[#ECE8F5] shadow-[0_24px_55px_-16px_rgba(68,51,122,0.14)] space-y-6 pr-card pr-border">
        {/* Brand & Hero Header */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AuthLeafLogo className="w-7 h-7 flex-shrink-0" />
              <span className="font-display font-bold text-2xl text-[#1D1E42] tracking-tight pr-text-main">
                Luma
              </span>
            </div>
            <ThemeSelector variant="switch" />
          </div>

          <h1 className="font-display text-2xl sm:text-[1.75rem] font-bold text-[#1D1E42] tracking-tight leading-snug pr-text-main">
            Calm focus practice,{' '}
            <span className="relative inline-block">
              built for kids.
              <svg
                viewBox="0 0 185 12"
                fill="none"
                aria-hidden="true"
                className="absolute -bottom-1.5 left-0 w-full h-2.5 pointer-events-none"
              >
                <path
                  d="M2 8.5C50 3 130 2.5 182 6.5"
                  stroke="#F7D469"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  className="pr-brush-stroke"
                />
              </svg>
              <svg
                viewBox="0 0 26 26"
                fill="none"
                aria-hidden="true"
                className="hidden sm:block absolute -top-4 -right-6 w-5 h-5 pointer-events-none"
              >
                <path
                  d="M4 11L7 3M12 13L20 6M15 20L24 18"
                  stroke="#F7D469"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  className="pr-brush-stroke"
                />
              </svg>
            </span>
          </h1>

          <p className="text-sm text-[#4D5270] leading-relaxed pr-text-muted">
            Eight adaptive attention, memory, and planning activities for children, paired with real-time caregiver analytics.
          </p>

          {/* Three Pastel Feature Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F4F0FD] border border-[#E7E0FA] text-xs font-bold text-[#1D1E42] pr-highlight pr-border pr-text-main">
              <Target className="w-3.5 h-3.5 text-[#55369E] pr-text-accent" aria-hidden="true" />
              <span>Build Focus</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FDF5E7] border border-[#F4E6CC] text-xs font-bold text-[#1D1E42] pr-surface pr-border pr-text-main">
              <Brain className="w-3.5 h-3.5 text-[#9A6E1C] pr-text-accent" aria-hidden="true" />
              <span>Boost Memory</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EDF3FC] border border-[#DCE7FA] text-xs font-bold text-[#1D1E42] pr-highlight pr-border pr-text-main">
              <CalendarCheck className="w-3.5 h-3.5 text-[#3B5BA9] pr-text-accent" aria-hidden="true" />
              <span>Build Planning</span>
            </span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 bg-coralsoft-50 border border-coralsoft-200 rounded-2xl text-xs font-medium text-coralsoft-600 text-center"
          >
            {error}
          </div>
        )}

        {/* Registered Account Sign In / Sign Up (Primary Auth Flow) */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <div>
              <label
                htmlFor="auth-display-name"
                className="text-xs font-bold text-[#1D1E42] block mb-1.5 pr-text-main"
              >
                Name or Nickname
              </label>
              <input
                id="auth-display-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Leo"
                className="w-full px-4 py-2.5 rounded-full bg-[#F4F1EC] border border-[#DFDAD2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B3CA6]/35 focus:border-[#5B3CA6] text-sm text-[#1D1E42] placeholder:text-[#7E8296] pr-input"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="text-xs font-bold text-[#1D1E42] flex items-center gap-1.5 mb-1.5 pr-text-main"
            >
              <Mail className="w-4 h-4 text-[#4E388E] pr-text-accent" aria-hidden="true" />
              <span>Email Address</span>
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="caregiver@example.com"
              className="w-full px-4 py-2.5 rounded-full bg-[#F4F1EC] border border-[#DFDAD2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B3CA6]/35 focus:border-[#5B3CA6] text-sm text-[#1D1E42] placeholder:text-[#7E8296] pr-input"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="text-xs font-bold text-[#1D1E42] flex items-center gap-1.5 mb-1.5 pr-text-main"
            >
              <Lock className="w-4 h-4 text-[#4E388E] pr-text-accent" aria-hidden="true" />
              <span>Password</span>
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-4 pr-11 py-2.5 rounded-full bg-[#F4F1EC] border border-[#DFDAD2] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5B3CA6]/35 focus:border-[#5B3CA6] text-sm text-[#1D1E42] placeholder:text-[#7E8296] pr-input"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-1.5 my-1 px-2.5 rounded-full text-[#4D5270] hover:text-[#1D1E42] hover:bg-black/5 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] pr-text-muted"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {isRegister && (
            <div>
              <span className="text-xs font-bold text-[#1D1E42] block mb-1.5 pr-text-main">
                Primary Role
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  aria-pressed={role === 'child'}
                  onClick={() => setRole('child')}
                  className={`py-2 text-xs rounded-full font-bold border text-center transition-colors ${
                    role === 'child'
                      ? 'border-[#53359B] bg-[#53359B] text-white pr-btn-primary'
                      : 'border-[#DDD7EC] text-[#4D5270] hover:bg-[#FAF8FE] pr-btn-secondary'
                  }`}
                >
                  Child
                </button>
                <button
                  type="button"
                  aria-pressed={role === 'caregiver'}
                  onClick={() => setRole('caregiver')}
                  className={`py-2 text-xs rounded-full font-bold border text-center transition-colors ${
                    role === 'caregiver'
                      ? 'border-[#53359B] bg-[#53359B] text-white pr-btn-primary'
                      : 'border-[#DDD7EC] text-[#4D5270] hover:bg-[#FAF8FE] pr-btn-secondary'
                  }`}
                >
                  Caregiver
                </button>
              </div>
            </div>
          )}

          <Button
            type="submit"
            variant="ghost"
            size="md"
            icon={isRegister ? null : LogIn}
            disabled={submitting}
            className="!rounded-full w-full min-h-[48px] bg-gradient-to-r from-[#53359B] to-[#6340B5] hover:from-[#472C88] hover:to-[#5636A3] text-white font-bold shadow-[0_12px_24px_-8px_rgba(83,53,155,0.55)] focus-visible:!ring-[#53359B] pr-btn-primary"
          >
            {isRegister ? 'Create Account' : 'Sign In'}
          </Button>
        </form>

        {/* Sign Up / Sign In Switch */}
        <div className="flex items-center justify-center gap-2 text-xs text-[#4D5270] pr-text-muted">
          <span>
            {isRegister ? 'Already have an account?' : "Don't have an account?"}
          </span>
          <button
            type="button"
            onClick={() => setIsRegister(!isRegister)}
            className="px-3 py-1 rounded-full bg-[#ECE6FB] hover:bg-[#E1D8F9] text-[#4C2F96] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#53359B] pr-highlight pr-text-main"
          >
            {isRegister ? 'Sign in' : 'Sign up'}
          </button>
        </div>

        {/* Section Divider */}
        <div className="flex items-center gap-3">
          <div className="h-px bg-[#ECE8F4] flex-1 pr-border" />
          <span className="text-xs text-[#6B708D] font-medium whitespace-nowrap pr-text-muted">
            or preview without signing in
          </span>
          <div className="h-px bg-[#ECE8F4] flex-1 pr-border" />
        </div>

        {/* Guest Demo Mode Quick Start (Clearly Distinguished from Registered Accounts) */}
        <div className="rounded-2xl bg-[#F6F4FD] border border-[#E7E0FA] p-4 space-y-2.5 pr-surface pr-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-[#5E6380] uppercase tracking-[0.14em] pr-text-muted">
              Quick Start
            </p>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white border border-[#E2DAF6] text-[10px] font-extrabold uppercase tracking-wider text-[#4C2F96] pr-card pr-border pr-text-accent">
              Guest Mode
            </span>
          </div>
          <p className="text-[11px] text-[#5C607D] leading-relaxed pr-text-muted">
            Explore locally in your browser without a Firebase account. Sign in above to sync progress across devices.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-0.5">
            <Button
              onClick={() => handleGuestDemo('child')}
              variant="secondary"
              size="md"
              icon={LayoutGrid}
              disabled={submitting}
              className="!rounded-full w-full min-h-[44px] bg-white hover:bg-[#FAF8FE] text-[#1D1E42] border border-[#DDD7EC] font-bold shadow-sm focus-visible:!ring-[#53359B] pr-btn-secondary"
            >
              Try Child Demo
            </Button>
            <Button
              onClick={() => handleGuestDemo('caregiver')}
              variant="secondary"
              size="md"
              icon={Users}
              disabled={submitting}
              className="!rounded-full w-full min-h-[44px] bg-white hover:bg-[#FAF8FE] text-[#1D1E42] border border-[#DDD7EC] font-bold shadow-sm focus-visible:!ring-[#53359B] pr-btn-secondary"
            >
              Try Caregiver Demo
            </Button>
          </div>
        </div>

        {/* Footer Strip */}
        <div className="rounded-2xl bg-[#F6F4FD] border border-[#ECE8F8] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#2E3254] pr-surface pr-border pr-text-main">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#4E388E] pr-text-accent flex-shrink-0" aria-hidden="true" />
            <span>Supportive practice tool · Non-diagnostic</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#2E3254] pr-text-main">
            {isDemoMode ? (
              <HardDrive className="w-4 h-4 text-[#4E388E] pr-text-accent flex-shrink-0" aria-hidden="true" />
            ) : (
              <Cloud className="w-4 h-4 text-[#4E388E] pr-text-accent flex-shrink-0" aria-hidden="true" />
            )}
            <span>{isDemoMode ? 'Local Demo Mode' : 'Cloud Sync Active'}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
