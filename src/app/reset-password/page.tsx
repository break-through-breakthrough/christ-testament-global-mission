'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { KeyRound, CheckCircle2 } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

function ResetPasswordInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [doneMsg, setDoneMsg] = useState('');

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'complete_reset', token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Password reset failed.');
      setDoneMsg(data.message || 'Your password has been reset.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md w-full mx-auto ctgm-surface border rounded-lg p-6 sm:p-8 space-y-4">
      <div className="flex items-center gap-2">
        <KeyRound className="w-5 h-5" style={{ color: 'var(--ctgm-secondary)' }} />
        <h1 className="font-serif-editorial text-2xl font-semibold">Reset Account Password</h1>
      </div>

      {!token ? (
        <div className="p-3 rounded border border-amber-300 bg-amber-50 text-amber-900 text-xs space-y-2">
          <p>This page completes verified password recovery links sent by Neon Auth.</p>
          <Link href="/" className="font-semibold underline">
            Return to Home &amp; Request Recovery Email
          </Link>
        </div>
      ) : doneMsg ? (
        <div className="p-4 rounded border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4" /> Password Updated
          </div>
          <p>{doneMsg}</p>
          <Link href="/studio" className="inline-block px-4 py-2 rounded ctgm-btn-primary text-xs font-semibold">
            Continue to Portal Login
          </Link>
        </div>
      ) : (
        <form onSubmit={handleReset} className="space-y-3">
          {error && <div className="p-3 rounded border border-red-300 bg-red-50 text-red-800 text-xs">{error}</div>}
          <div>
            <label className="block text-xs font-medium mb-1">New Password (min 8 characters)</label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 rounded border ctgm-surface text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 rounded border ctgm-surface text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Updating Password...' : 'Confirm Password Reset'}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <Suspense fallback={<div className="text-xs ctgm-muted">Loading password reset...</div>}>
          <ResetPasswordInner />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
