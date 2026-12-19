'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { X } from 'lucide-react';
import { PasswordInput } from './PasswordInput';
import { usePortal } from './PortalContext';
import { MinistryLogo } from './MinistryLogo';
import { ROLE_LABELS } from '@/lib/permissions';
import type { RoleName } from '@/lib/types';

export function AuthDialog({
  open,
  onClose,
  defaultMode = 'signin',
  redirectTo,
  lockToMemberPortal = false,
}: {
  open: boolean;
  onClose: () => void;
  defaultMode?: 'signin' | 'register' | 'recovery';
  redirectTo?: string;
  lockToMemberPortal?: boolean;
}) {
  const router = useRouter();
  const { organization, dbConfigured, refresh } = usePortal();
  const [portalGroup, setPortalGroup] = useState<'members' | 'leadership' | 'quick_pin'>('members');
  const [mode, setMode] = useState<'signin' | 'register' | 'recovery'>(defaultMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<RoleName>('administrator');
  const [department, setDepartment] = useState('');
  const [leadershipCode, setLeadershipCode] = useState('');
  const [quickPin, setQuickPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialProviders, setSocialProviders] = useState<Array<{ id: string; label: string }>>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (open) {
      setMode(defaultMode);
      setPortalGroup('members');
      setError('');
      setNotice('');
      fetch('/api/auth/providers', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (Array.isArray(d?.socialProviders)) setSocialProviders(d.socialProviders);
        })
        .catch(() => {});
    }
  }, [open, defaultMode]);

  if (!open) return null;

  const handleQuickPinUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/quick-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: quickPin }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid Manager Quick PIN.');
      setQuickPin('');
      await refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify Quick PIN.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!dbConfigured) {
      setError(
        'Member & Leadership email accounts require Neon DATABASE_URL in .env.local or Vercel. You can use the Manager Quick PIN tab to unlock the Manager Portal.'
      );
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signin') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Sign-in failed.');
        await refresh();
        router.refresh();
        onClose();
        if (redirectTo && redirectTo.startsWith('/')) {
          router.push(redirectTo);
        }
      } else if (mode === 'register') {
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
          throw new Error('Password must be at least 8 characters and include both letters and numbers.');
        }
        if (password !== confirmPassword) {
          throw new Error('Password and Confirm Password do not match.');
        }
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName,
            email,
            password,
            role: portalGroup === 'leadership' ? role : 'viewer',
            department: portalGroup === 'leadership' ? department : null,
            leadershipCode: portalGroup === 'leadership' ? leadershipCode : undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Registration failed.');
        await refresh();
        router.refresh();
        onClose();
        if (redirectTo && redirectTo.startsWith('/')) {
          router.push(redirectTo);
        }
      } else {
        setNotice(
          'To reset an email account password, sign in and update it in Profile & My Notes or contact a Senior Administrator to update your access.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="ctgm-surface border rounded-lg w-full max-w-md shadow-2xl overflow-hidden">
        <div
          className="px-6 py-5 text-white flex items-center justify-between"
          style={{ backgroundColor: 'var(--ctgm-nav)' }}
        >
          <div className="flex items-center gap-3">
            <MinistryLogo logoUrl={organization.logo_url} name={organization.name} widthPx={36} />
            <div>
              <div className="text-[11px] uppercase tracking-widest text-[#C6A464] font-semibold">
                {organization.short_name}
              </div>
              <h2 className="font-serif-editorial text-xl font-semibold">
                {portalGroup === 'quick_pin'
                  ? 'Manager Portal Quick PIN'
                  : portalGroup === 'leadership'
                  ? 'Leadership Portal Access'
                  : 'Members & Viewers Portal'}
              </h2>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* 3-way portal separation: Members/Viewers | Leadership Login | Manager Quick PIN */}
          {!lockToMemberPortal && (
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded ctgm-surface-alt border text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setPortalGroup('members');
                setError('');
                setNotice('');
              }}
              className={`py-2 px-1 rounded cursor-pointer ${
                portalGroup === 'members' ? 'ctgm-btn-primary' : 'ctgm-muted'
              }`}
            >
              Members / Viewers
            </button>
            <button
              type="button"
              onClick={() => {
                setPortalGroup('leadership');
                setError('');
                setNotice('');
              }}
              className={`py-2 px-1 rounded cursor-pointer ${
                portalGroup === 'leadership' ? 'ctgm-btn-primary' : 'ctgm-muted'
              }`}
            >
              Leadership Login
            </button>
            <button
              type="button"
              onClick={() => {
                setPortalGroup('quick_pin');
                setError('');
                setNotice('');
              }}
              className={`py-2 px-1 rounded cursor-pointer ${
                portalGroup === 'quick_pin' ? 'ctgm-btn-accent' : 'ctgm-muted'
              }`}
            >
              Quick PIN (Manager)
            </button>
          </div>
          )}

          {error && (
            <div className="p-3 rounded border border-red-300 bg-red-50 text-red-800 text-xs">{error}</div>
          )}
          {notice && (
            <div className="p-3 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs">{notice}</div>
          )}

          {portalGroup === 'quick_pin' ? (
            <form onSubmit={handleQuickPinUnlock} className="space-y-4">
              <p className="text-xs ctgm-muted leading-relaxed">
                Enter the authorized Manager Portal Quick PIN linked to{' '}
                <strong>christtestamentglobalmission@gmail.com</strong> to open the Manager Dashboard. Separate from
                ordinary member accounts.
              </p>
              <div>
                <PasswordInput
                  id="quick-pin-input"
                  label="Manager Quick PIN"
                  toggleLabel="Manager Quick PIN"
                  inputMode="numeric"
                  required
                  minLength={4}
                  value={quickPin}
                  onChange={(e) => setQuickPin(e.target.value)}
                  placeholder="Enter Quick PIN"
                  className="w-full px-3 py-2.5 rounded border ctgm-surface text-base tracking-[0.35em] text-center font-mono-data"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded ctgm-btn-accent text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Verifying PIN...' : 'Unlock Manager Portal'}
              </button>
            </form>
          ) : (
            <>
              <div className="flex gap-4 border-b pb-2.5 text-xs font-semibold" style={{ borderColor: 'var(--ctgm-border)' }}>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError('');
                    setNotice('');
                  }}
                  className={`cursor-pointer ${mode === 'signin' ? 'underline underline-offset-8' : 'ctgm-muted'}`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                    setNotice('');
                  }}
                  className={`cursor-pointer ${mode === 'register' ? 'underline underline-offset-8' : 'ctgm-muted'}`}
                >
                  Register
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('recovery');
                    setError('');
                    setNotice('');
                  }}
                  className={`cursor-pointer ${mode === 'recovery' ? 'underline underline-offset-8' : 'ctgm-muted'}`}
                >
                  Reset Password
                </button>
              </div>

              {portalGroup === 'members' && mode !== 'recovery' && socialProviders.length > 0 && (
                <div className="space-y-2 pb-1">
                  {socialProviders.map((prov) => (
                    <a
                      key={prov.id}
                      href={`/api/auth/oauth/${prov.id}?redirect=${encodeURIComponent(redirectTo || '/profile')}`}
                      className="w-full py-2.5 px-3 rounded border ctgm-surface text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90"
                    >
                      {prov.label}
                    </a>
                  ))}
                  <div className="text-center text-[10px] uppercase tracking-wider ctgm-muted pt-1">
                    Or continue with Email &amp; Password
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {portalGroup === 'members' && mode === 'register' && (
                  <div className="p-2.5 rounded border text-xs ctgm-surface-alt" style={{ borderColor: 'var(--ctgm-border)' }}>
                    <strong>100% Free Membership:</strong> Registration is completely free with no subscription fees or hidden charges.
                  </div>
                )}
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full px-3 py-2 rounded border ctgm-surface text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded border ctgm-surface text-sm"
                  />
                </div>

                {mode !== 'recovery' && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <PasswordInput
                        id="auth-password"
                        label="Password"
                        toggleLabel="password"
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full px-3 py-2 rounded border ctgm-surface text-sm"
                      />
                      {mode === 'signin' && (
                        <div className="flex justify-end">
                          <Link
                            href="/forgot-password"
                            onClick={onClose}
                            className="text-xs font-medium underline"
                            style={{ color: 'var(--ctgm-accent)' }}
                          >
                            Forgot Password?
                          </Link>
                        </div>
                      )}
                    </div>
                    {mode === 'register' && (
                      <div className="space-y-1">
                        <PasswordInput
                          id="auth-confirm-password"
                          label="Confirm Password"
                          toggleLabel="confirm password"
                          required
                          minLength={8}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full px-3 py-2 rounded border ctgm-surface text-sm"
                        />
                        {confirmPassword.length > 0 && password !== confirmPassword && (
                          <p className="text-[11px] text-red-700">Passwords do not match.</p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {mode === 'register' && portalGroup === 'leadership' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium mb-1">Assigned Role</label>
                        <select
                          value={role}
                          onChange={(e) => setRole(e.target.value as RoleName)}
                          className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                        >
                          {(Object.keys(ROLE_LABELS) as RoleName[])
                            .filter((r) => r !== 'viewer')
                            .map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Department</label>
                        <input
                          type="text"
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          placeholder="e.g. Missions / Treasury"
                          className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <PasswordInput
                        id="leadership-auth-code"
                        label="Leadership Authorization Code"
                        toggleLabel="Leadership Authorization Code"
                        required
                        value={leadershipCode}
                        onChange={(e) => setLeadershipCode(e.target.value)}
                        placeholder="Enter Leadership Authorization Code"
                        className="w-full px-3 py-2 rounded border ctgm-surface text-sm font-mono-data"
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
                >
                  {loading
                    ? 'Processing...'
                    : mode === 'signin'
                    ? portalGroup === 'leadership'
                      ? 'Sign In to Leadership Portal'
                      : 'Sign In as Member / Viewer'
                    : mode === 'register'
                    ? 'Complete Registration'
                    : 'Send Recovery Link'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
