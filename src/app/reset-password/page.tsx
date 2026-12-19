'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

export default function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [checking, setChecking] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('token') || '';
    setToken(t);
    if (!t) {
      setTokenValid(false);
      setTokenError('No password reset token found in this link.');
      setChecking(false);
      return;
    }

    fetch(`/api/auth/reset-password?token=${encodeURIComponent(t)}`, { cache: 'no-store' })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (r.ok && d.valid) {
          setTokenValid(true);
        } else {
          setTokenValid(false);
          setTokenError(d.error || 'This reset link is invalid or has expired.');
        }
      })
      .catch(() => {
        setTokenValid(false);
        setTokenError('Unable to verify reset link.');
      })
      .finally(() => setChecking(false));
  }, []);

  const hasLength = newPassword.length >= 8;
  const hasLetterAndNum = /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!hasLength || !hasLetterAndNum) {
      setFormError('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (!passwordsMatch) {
      setFormError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword, confirmPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || 'Unable to reset password.');
        return;
      }
      setSuccess(true);
      setTimeout(() => {
        router.push('/profile');
      }, 2200);
    } catch {
      setFormError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md ctgm-surface border rounded-lg p-6 sm:p-8 space-y-5 shadow-sm">
          <div className="text-center space-y-1">
            <div className="mx-auto w-11 h-11 rounded-full ctgm-surface-alt border flex items-center justify-center mb-2">
              <Lock className="w-5 h-5 text-[#8B6F3E]" />
            </div>
            <h1 className="font-serif-editorial text-3xl font-semibold">Create New Password</h1>
            <p className="text-xs ctgm-muted">Christ Testament Global Mission Account Security</p>
          </div>

          {checking ? (
            <p className="text-xs ctgm-muted text-center py-6">Verifying reset link...</p>
          ) : success ? (
            <div className="p-4 rounded border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs space-y-2 text-center">
              <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-700" />
              <div className="font-semibold">Password Updated Successfully</div>
              <p>All previous sessions have been revoked. Redirecting you to sign in...</p>
              <Link href="/profile" className="inline-block underline font-semibold pt-1">
                Go to Sign In
              </Link>
            </div>
          ) : !tokenValid ? (
            <div className="space-y-4 text-center">
              <div className="p-3.5 rounded border border-red-300 bg-red-50 text-red-800 text-xs">{tokenError}</div>
              <Link
                href="/forgot-password"
                className="inline-block px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider"
              >
                Request New Reset Link
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              {formError && (
                <div className="p-3 rounded border border-red-300 bg-red-50 text-red-800">{formError}</div>
              )}

              <div>
                <label className="block font-medium mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    className="w-full px-3 py-2.5 pr-10 rounded border ctgm-surface text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showNew ? 'Hide password' : 'Show password'}
                    onClick={() => setShowNew((v) => !v)}
                    className="absolute right-2.5 top-2.5 ctgm-muted cursor-pointer"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-medium mb-1">Confirm New Password</label>
                <div className="relative">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full px-3 py-2.5 pr-10 rounded border ctgm-surface text-sm"
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-2.5 top-2.5 ctgm-muted cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="p-3 rounded border ctgm-surface-alt space-y-1 text-[11px]">
                <div className={hasLength ? 'text-emerald-700 font-medium' : 'ctgm-muted'}>
                  {hasLength ? '✓' : '○'} At least 8 characters
                </div>
                <div className={hasLetterAndNum ? 'text-emerald-700 font-medium' : 'ctgm-muted'}>
                  {hasLetterAndNum ? '✓' : '○'} Contains both letters and numbers
                </div>
                <div className={passwordsMatch ? 'text-emerald-700 font-medium' : 'ctgm-muted'}>
                  {passwordsMatch ? '✓' : '○'} Passwords match
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded ctgm-btn-primary font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Updating Password...' : 'RESET PASSWORD'}
              </button>
            </form>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
