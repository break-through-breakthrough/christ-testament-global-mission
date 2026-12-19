'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MailCheck, Send } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Unable to send password reset link.');
      } else {
        setMessage(
          data.message ||
            'If an account with that email address exists, we have sent password reset instructions. Please check your email.'
        );
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md ctgm-surface border rounded-lg p-6 sm:p-8 space-y-5 shadow-sm">
          <div>
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs ctgm-muted hover:underline mb-4">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
            </Link>
            <div className="text-[11px] uppercase tracking-widest font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
              Account Recovery
            </div>
            <h1 className="font-serif-editorial text-3xl font-semibold mt-1">Forgot Password?</h1>
            <p className="text-xs ctgm-muted mt-1 leading-relaxed">
              Enter your registered email address and we will send you a secure, single-use link to create a new password.
            </p>
          </div>

          {message ? (
            <div className="p-4 rounded border border-emerald-300 bg-emerald-50 text-emerald-900 space-y-2 text-xs">
              <div className="font-semibold flex items-center gap-2">
                <MailCheck className="w-4 h-4" /> Check Your Email
              </div>
              <p>{message}</p>
              <p className="text-[11px] text-emerald-800">
                If you registered exclusively with Google, Facebook, Apple, or Microsoft, your password is managed by that provider.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3 rounded border border-red-300 bg-red-50 text-red-800 text-xs">{error}</div>
              )}
              <div>
                <label htmlFor="recovery-email" className="block text-xs font-medium mb-1">
                  Registered Email Address
                </label>
                <input
                  id="recovery-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2.5 rounded border ctgm-surface text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {loading ? 'Sending...' : 'SEND RESET LINK'}
              </button>
            </form>
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
