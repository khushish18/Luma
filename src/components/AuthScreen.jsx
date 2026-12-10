import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Button } from './Button';
import { LumaLogoMark } from './cozy/CozyIllustrations';
import { ShieldCheck } from 'lucide-react';

export function AuthScreen() {
  const { login, register, guestLogin, isDemoMode } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <div className="min-h-screen bg-luma-ivory flex flex-col justify-center items-center px-4 py-10 selection:bg-luma-butter">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-luma-border shadow-luma-editorial space-y-6">
        {/* Brand Header */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <LumaLogoMark className="w-9 h-9" />
            <span className="font-display font-semibold text-2xl text-luma-ink tracking-tight">
              Luma
            </span>
          </div>
          <h1 className="font-display text-2xl font-semibold text-luma-ink tracking-tight">
            Calm focus practice, built for kids.
          </h1>
          <p className="text-sm text-luma-ink-muted leading-relaxed">
            Eight adaptive attention, memory, and planning activities for children, paired with real-time caregiver analytics.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 bg-coralsoft-50 border border-coralsoft-200 rounded-xl text-xs text-coralsoft-600 text-center"
          >
            {error}
          </div>
        )}

        {/* Instant Exploration */}
        <div className="space-y-2.5">
          <p className="text-[11px] font-semibold text-luma-ink-soft uppercase tracking-wider">
            Quick Start
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button
              onClick={() => handleGuestDemo('child')}
              variant="terracotta"
              size="md"
              disabled={submitting}
            >
              Enter Studio
            </Button>
            <Button
              onClick={() => handleGuestDemo('caregiver')}
              variant="secondary"
              size="md"
              disabled={submitting}
            >
              Caregiver View
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="h-px bg-luma-border flex-1" />
          <span className="text-xs text-luma-ink-soft font-medium">or email</span>
          <div className="h-px bg-luma-border flex-1" />
        </div>

        {/* Email / Password Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <div>
              <label htmlFor="auth-display-name" className="text-xs font-semibold text-luma-ink block mb-1.5">
                Name or Nickname
              </label>
              <input
                id="auth-display-name"
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Leo"
                className="w-full px-3.5 py-2.5 rounded-xl bg-luma-ivory border border-luma-border focus:outline-none focus:ring-2 focus:ring-luma-forest text-sm text-luma-ink"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="text-xs font-semibold text-luma-ink block mb-1.5">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="caregiver@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-luma-ivory border border-luma-border focus:outline-none focus:ring-2 focus:ring-luma-forest text-sm text-luma-ink"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="text-xs font-semibold text-luma-ink block mb-1.5">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-luma-ivory border border-luma-border focus:outline-none focus:ring-2 focus:ring-luma-forest text-sm text-luma-ink"
            />
          </div>

          {isRegister && (
            <div>
              <span className="text-xs font-semibold text-luma-ink block mb-1.5">
                Primary Role
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={role === 'child'}
                  onClick={() => setRole('child')}
                  className={`py-2 text-xs rounded-xl font-semibold border text-center transition-colors ${
                    role === 'child'
                      ? 'border-luma-forest bg-luma-forest text-white'
                      : 'border-luma-border text-luma-ink-muted'
                  }`}
                >
                  Child
                </button>
                <button
                  type="button"
                  aria-pressed={role === 'caregiver'}
                  onClick={() => setRole('caregiver')}
                  className={`py-2 text-xs rounded-xl font-semibold border text-center transition-colors ${
                    role === 'caregiver'
                      ? 'border-luma-forest bg-luma-forest text-white'
                      : 'border-luma-border text-luma-ink-muted'
                  }`}
                >
                  Caregiver
                </button>
              </div>
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={submitting}
            className="w-full"
          >
            {isRegister ? 'Create Account' : 'Sign In'}
          </Button>
        </form>

        <div className="text-center">
          <button
            type="button"
            onClick={() => setIsRegister(!isRegister)}
            className="text-xs text-luma-forest hover:underline font-semibold"
          >
            {isRegister ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
          </button>
        </div>

        <div className="pt-3 border-t border-luma-border flex items-center justify-between text-[11px] text-luma-ink-soft">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-luma-forest" />
            <span>Supportive practice tool · Non-diagnostic</span>
          </span>
          <span className="font-semibold text-luma-forest">
            {isDemoMode ? 'Local Demo Mode' : 'Cloud Sync Active'}
          </span>
        </div>
      </div>
    </div>
  );
}
