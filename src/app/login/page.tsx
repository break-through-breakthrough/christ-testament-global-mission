'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { MinistryLogo } from '@/components/MinistryLogo';
import { PasswordInput } from '@/components/PasswordInput';
import { usePortal } from '@/components/PortalContext';

export default function LoginPage() {
  const router = useRouter();
  const { organization, refresh } = usePortal();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [socialProviders, setSocialProviders] = useState<Array<{ id: string; label: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [redirectTo, setRedirectTo] = useState('/profile');

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('redirect');
    if (r && r.startsWith('/')) setRedirectTo(r);
    fetch('/api/auth/providers', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d) => {
        if (Array.isArray(d?.socialProviders)) setSocialProviders(d.socialProviders);
      })
      .catch(() => {});
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Invalid email or password.');
        return;
      }
      await refresh();
      router.push(redirectTo);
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
        <div className="w-full max-w-md ctgm-surface border rounded-xl overflow-hidden shadow-md">
          <div className="p-6 text-center text-white space-y-2" style={{ backgroundColor: 'var(--ctgm-nav)' }}>
            <div className="flex justify-center">
              <MinistryLogo logoUrl={organization.logo_url} name={organization.name} widthPx={52} />
            </div>
            <div className="text-[11px] uppercase tracking-widest text-[#C6A464] font-semibold">
              {organization.short_name}
            </div>
            <h1 className="font-serif-editorial text-3xl font-semibold">Welcome Back</h1>
            <p className="text-xs text-slate-300">
              Sign in to stay connected with Christ Testament Global Mission.
            </p>
          </div>

          <div className="p-6 space-y-4">
            {error && (
              <div className="p-3 rounded border border-red-300 bg-red-50 text-red-800 text-xs">{error}</div>
            )}

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium mb-1">
                  Email Address
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2.5 rounded border ctgm-surface text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <PasswordInput
                  id="login-password"
                  label="Password"
                  toggleLabel="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3 py-2.5 rounded border ctgm-surface text-sm"
                />
                <div className="flex justify-end">
                  <Link href="/forgot-password" className="text-xs font-medium underline" style={{ color: 'var(--ctgm-accent)' }}>
                    Forgot Password?
                  </Link>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                {loading ? 'Signing In...' : 'Sign In'}
              </button>
            </form>

            {socialProviders.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-3 text-[10px] uppercase tracking-widest ctgm-muted font-semibold">
                  <span className="flex-1 h-px" style={{ backgroundColor: 'var(--ctgm-border)' }} />
                  OR CONTINUE WITH
                  <span className="flex-1 h-px" style={{ backgroundColor: 'var(--ctgm-border)' }} />
                </div>
                <div className="space-y-2">
                  {socialProviders.map((prov) => (
                    <a
                      key={prov.id}
                      href={`/api/auth/oauth/${prov.id}?redirect=${encodeURIComponent(redirectTo)}`}
                      className="w-full py-2.5 px-3 rounded border ctgm-surface text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90"
                    >
                      {prov.label}
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t text-center text-xs ctgm-muted" style={{ borderColor: 'var(--ctgm-border)' }}>
              New to CTGM?{' '}
              <Link href="/profile" className="font-semibold underline" style={{ color: 'var(--ctgm-nav)' }}>
                Create Free Account
              </Link>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
