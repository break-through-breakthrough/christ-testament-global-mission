'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X, Shield, User as UserIcon, LogOut, Search } from 'lucide-react';
import { MinistryLogo } from './MinistryLogo';
import { usePortal } from './PortalContext';
import { canAccessStudio } from '@/lib/permissions';
import { AuthDialog } from './AuthDialog';
import { GlobalSearchModal } from './GlobalSearchModal';
import { NotificationBell } from './NotificationBell';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/scriptures', label: 'Scriptures' },
  { href: '/events', label: 'Events' },
  { href: '/sermons', label: 'Sermons' },
  { href: '/media', label: 'Media' },
  { href: '/ministry', label: 'Ministry' },
  { href: '/giving', label: 'Giving' },
  { href: '/about', label: 'About' },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { organization, user, signOut } = usePortal();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const closeOnResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };
    window.addEventListener('resize', closeOnResize);
    window.addEventListener('orientationchange', closeOnResize);
    return () => {
      window.removeEventListener('resize', closeOnResize);
      window.removeEventListener('orientationchange', closeOnResize);
    };
  }, []);

  const isLeader = canAccessStudio(user);

  return (
    <>
      <header
        className="sticky top-0 z-40 border-b border-white/10 text-white safe-top no-print"
        style={{ backgroundColor: 'var(--ctgm-nav)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 min-w-0">
            <MinistryLogo
              logoUrl={organization.logo_url}
              name={organization.name}
              widthPx={Math.min(44, organization.logo_width_px || 40)}
            />
            <div className="min-w-0">
              <div className="font-serif-editorial font-semibold text-base sm:text-lg tracking-wide truncate uppercase">
                {organization.name}
              </div>
              <div className="text-[11px] text-slate-300 truncate hidden sm:block">
                {organization.short_name} · Official Ministry Portal
              </div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-2 text-xs font-medium tracking-wide transition rounded ${
                    active
                      ? 'text-white bg-white/12 border-b-2 border-[#C6A464]'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search CTGM content"
              title="Search sermons, videos, photos, events & scriptures"
              className="p-2 rounded border border-white/15 text-slate-200 hover:text-white hover:border-[#C6A464] hover:bg-white/10 transition cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <NotificationBell />

            <Link
              href="/studio"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-white/20 text-xs font-medium text-slate-200 hover:text-white hover:border-[#C6A464] transition"
            >
              <Shield className="w-3.5 h-3.5 text-[#C6A464]" />
              {isLeader ? 'Leadership Studio' : 'Leadership Portal'}
            </Link>

            {user ? (
              <div className="inline-flex items-center gap-1.5">
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-medium"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline max-w-[120px] truncate">My Account</span>
                </Link>
                <button
                  type="button"
                  onClick={signOut}
                  title="Sign Out / Switch Account"
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-white/20 text-[11px] font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" /> Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="px-3.5 py-1.5 rounded text-xs font-semibold cursor-pointer transition whitespace-nowrap"
                style={{ backgroundColor: 'var(--ctgm-accent)', color: '#ffffff' }}
              >
                Register / Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="lg:hidden p-2 rounded border border-white/15 hover:bg-white/10"
              aria-label="Toggle mobile menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-white/10 px-4 py-4 space-y-1 bg-black/25">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`block px-3 py-2.5 rounded text-sm font-medium ${
                  pathname === item.href ? 'bg-white/15 text-white' : 'text-slate-300'
                }`}
              >
                {item.label}
              </Link>
            ))}
            <div className="pt-2 border-t border-white/10 flex flex-col gap-1">
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded text-sm font-medium text-slate-200"
              >
                Profile & My Notes
              </Link>
              <Link
                href="/studio"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded text-sm font-semibold text-[#C6A464]"
              >
                Leadership Management Studio
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  window.dispatchEvent(new Event('ctgm:open-install'));
                }}
                className="text-left px-3 py-2.5 rounded text-sm font-medium text-slate-200 cursor-pointer"
              >
                Install Phone App
              </button>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    signOut();
                  }}
                  className="text-left px-3 py-2.5 rounded text-sm font-medium text-red-300 cursor-pointer"
                >
                  Sign Out ({user.email})
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <AuthDialog open={authOpen} onClose={() => setAuthOpen(false)} />
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
