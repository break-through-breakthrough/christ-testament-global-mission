'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  FileAudio,
  FolderKanban,
  HandHeart,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Images,
  Info,
  LayoutGrid,
  LogIn,
  LogOut,
  Mail,
  Search,
  Settings,
  UserCheck,
  UserCircle,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { usePortal } from './PortalContext';
import { AuthDialog } from './AuthDialog';
import { GlobalSearchModal } from './GlobalSearchModal';
import type { NotificationItem } from '@/lib/types';

type SheetKind = 'category' | 'updates' | 'account' | null;

const CATEGORY_ITEMS = [
  { label: 'Daily Scriptures', href: '/scriptures', icon: BookOpen },
  { label: 'Sermons', href: '/sermons', icon: FileAudio },
  { label: 'Media', href: '/media', icon: ImageIcon },
  { label: 'Events', href: '/events', icon: Calendar },
  { label: 'Group Photos', href: '/media?tab=albums', icon: Images },
  { label: 'Projects', href: '/ministry?tab=projects', icon: FolderKanban },
  { label: 'Leadership', href: '/ministry?tab=leaders', icon: Users },
  { label: 'Departments', href: '/ministry?tab=departments', icon: Building2 },
  { label: 'Prayer Requests', href: '/about#prayer', icon: HandHeart },
  { label: 'Testimonies', href: '/ministry?tab=impact', icon: Award },
  { label: 'About CTGM', href: '/about', icon: Info },
  { label: 'Contact Us', href: '/about#contact', icon: Mail },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const { user, updates, signOut } = usePortal();
  const [activeSheet, setActiveSheet] = useState<SheetKind>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'register' | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    setActiveSheet(null);
  }, [pathname]);

  useEffect(() => {
    if (activeSheet !== 'updates') return;
    fetch('/api/notifications', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.notifications)) {
          setNotifications(d.notifications);
        }
      })
      .catch(() => {});
  }, [activeSheet]);

  // Keep Administration Studio navigation completely separate from mobile bottom member navigation
  if (pathname?.startsWith('/studio')) {
    return null;
  }

  const isHomeActive = pathname === '/' && activeSheet === null;
  const isCategoryActive =
    activeSheet === 'category' ||
    ['/scriptures', '/sermons', '/media', '/events', '/ministry', '/about', '/giving'].some((p) =>
      pathname?.startsWith(p)
    );
  const isUpdatesActive = activeSheet === 'updates';
  const isAccountActive = activeSheet === 'account' || pathname?.startsWith('/profile');

  const updatesCount = updates.length + notifications.length;

  return (
    <>
      {/* Overlay Drawer Sheets for Category, Updates, Account */}
      {activeSheet && (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs lg:hidden flex items-end no-print"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="ctgm-surface border-t w-full rounded-t-2xl max-h-[82vh] flex flex-col overflow-hidden shadow-2xl mb-[68px]"
            style={{ borderColor: 'var(--ctgm-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-3.5 text-white flex items-center justify-between"
              style={{ backgroundColor: 'var(--ctgm-nav)' }}
            >
              <div>
                <div className="text-[10px] uppercase tracking-widest text-[#C6A464] font-semibold">
                  Christ Testament Global Mission
                </div>
                <h2 className="font-serif-editorial text-xl font-semibold">
                  {activeSheet === 'category'
                    ? 'Browse Ministry Categories'
                    : activeSheet === 'updates'
                    ? 'Updates, Notices & Alerts'
                    : user
                    ? `Account · ${user.full_name}`
                    : 'Member Account & Access'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                aria-label="Close menu"
                className="p-1.5 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {activeSheet === 'category' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSheet(null);
                      setSearchOpen(true);
                    }}
                    className="w-full px-3.5 py-2.5 rounded border ctgm-surface-alt flex items-center gap-2.5 text-xs font-medium text-left cursor-pointer"
                  >
                    <Search className="w-4 h-4 text-[#8B6F3E]" />
                    <span className="ctgm-muted">Search sermons, videos, photos, events, projects...</span>
                  </button>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    {CATEGORY_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setActiveSheet(null)}
                          className="ctgm-surface-alt border rounded-lg p-3.5 flex items-center gap-2.5 font-semibold hover:opacity-90 active:scale-[0.99] transition"
                        >
                          <Icon className="w-4 h-4 shrink-0 text-[#8B6F3E]" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </>
              )}

              {activeSheet === 'updates' && (
                <div className="space-y-3 text-xs">
                  {notifications.length > 0 && (
                    <div className="space-y-2">
                      <div className="uppercase tracking-wider font-semibold text-[11px]" style={{ color: 'var(--ctgm-secondary)' }}>
                        Recent Notifications
                      </div>
                      {notifications.slice(0, 8).map((n) => (
                        <Link
                          key={n.id}
                          href={n.target_url || '/'}
                          onClick={() => setActiveSheet(null)}
                          className="block ctgm-surface-alt border rounded p-3 space-y-1 hover:opacity-90"
                        >
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold">{n.title}</span>
                            <span className="text-[10px] font-mono-data ctgm-muted shrink-0">
                              {new Date(n.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="ctgm-muted line-clamp-2">{n.body}</p>
                        </Link>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="uppercase tracking-wider font-semibold text-[11px]" style={{ color: 'var(--ctgm-secondary)' }}>
                        Ministry Announcements
                      </span>
                      <Link href="/sermons" onClick={() => setActiveSheet(null)} className="underline font-semibold">
                        View All
                      </Link>
                    </div>
                    {updates.length > 0 ? (
                      updates.slice(0, 10).map((u) => (
                        <Link
                          key={u.id}
                          href="/sermons"
                          onClick={() => setActiveSheet(null)}
                          className="block ctgm-surface-alt border rounded p-3 space-y-1"
                        >
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold">{u.title}</span>
                            <span className="text-[10px] uppercase font-mono-data ctgm-muted shrink-0">{u.category}</span>
                          </div>
                          <p className="ctgm-muted line-clamp-2">{u.body}</p>
                        </Link>
                      ))
                    ) : (
                      <p className="ctgm-muted py-4 text-center">No recent ministry updates posted yet.</p>
                    )}
                  </div>
                </div>
              )}

              {activeSheet === 'account' && (
                <div className="space-y-2 text-xs">
                  {user ? (
                    <>
                      <div className="ctgm-surface-alt border rounded p-3.5 mb-2">
                        <div className="font-semibold text-sm">{user.full_name}</div>
                        <div className="ctgm-muted">{user.email}</div>
                      </div>
                      <Link
                        href="/profile"
                        onClick={() => setActiveSheet(null)}
                        className="flex items-center gap-3 px-3.5 py-3 rounded border ctgm-surface font-semibold"
                      >
                        <UserCircle className="w-4 h-4 text-[#8B6F3E]" /> My Profile
                      </Link>
                      <Link
                        href="/profile#account"
                        onClick={() => setActiveSheet(null)}
                        className="flex items-center gap-3 px-3.5 py-3 rounded border ctgm-surface font-semibold"
                      >
                        <UserCheck className="w-4 h-4 text-[#8B6F3E]" /> My Account
                      </Link>
                      <Link
                        href="/profile#notes"
                        onClick={() => setActiveSheet(null)}
                        className="flex items-center gap-3 px-3.5 py-3 rounded border ctgm-surface font-semibold"
                      >
                        <Activity className="w-4 h-4 text-[#8B6F3E]" /> My Activities &amp; Study Notes
                      </Link>
                      <Link
                        href="/profile#notifications"
                        onClick={() => setActiveSheet(null)}
                        className="flex items-center gap-3 px-3.5 py-3 rounded border ctgm-surface font-semibold"
                      >
                        <Bell className="w-4 h-4 text-[#8B6F3E]" /> My Notifications
                      </Link>
                      <Link
                        href="/profile#settings"
                        onClick={() => setActiveSheet(null)}
                        className="flex items-center gap-3 px-3.5 py-3 rounded border ctgm-surface font-semibold"
                      >
                        <Settings className="w-4 h-4 text-[#8B6F3E]" /> Settings
                      </Link>
                      <Link
                        href="/about#contact"
                        onClick={() => setActiveSheet(null)}
                        className="flex items-center gap-3 px-3.5 py-3 rounded border ctgm-surface font-semibold"
                      >
                        <HelpCircle className="w-4 h-4 text-[#8B6F3E]" /> Help and Support
                      </Link>
                      <button
                        type="button"
                        onClick={async () => {
                          setActiveSheet(null);
                          await signOut();
                        }}
                        className="w-full flex items-center gap-3 px-3.5 py-3 rounded border border-red-300 text-red-700 font-semibold cursor-pointer text-left"
                      >
                        <LogOut className="w-4 h-4" /> Sign Out
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSheet(null);
                          setAuthMode('signin');
                        }}
                        className="w-full flex items-center gap-3 px-3.5 py-3 rounded ctgm-btn-primary font-semibold cursor-pointer text-left"
                      >
                        <LogIn className="w-4 h-4 text-[#C6A464]" /> Register / Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSheet(null);
                          setAuthMode('register');
                        }}
                        className="w-full flex items-center gap-3 px-3.5 py-3 rounded ctgm-btn-accent font-semibold cursor-pointer text-left"
                      >
                        <UserPlus className="w-4 h-4" /> Create Account (Free)
                      </button>
                      <Link
                        href="/about"
                        onClick={() => setActiveSheet(null)}
                        className="flex items-center gap-3 px-3.5 py-3 rounded border ctgm-surface font-semibold"
                      >
                        <Info className="w-4 h-4 text-[#8B6F3E]" /> About Membership
                      </Link>
                      <Link
                        href="/about#contact"
                        onClick={() => setActiveSheet(null)}
                        className="flex items-center gap-3 px-3.5 py-3 rounded border ctgm-surface font-semibold"
                      >
                        <HelpCircle className="w-4 h-4 text-[#8B6F3E]" /> Help and Support
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 lg:hidden border-t border-white/15 text-white safe-bottom no-print"
        style={{ backgroundColor: 'var(--ctgm-nav)' }}
      >
        <div className="grid grid-cols-4 max-w-lg mx-auto">
          <Link
            href="/"
            onClick={() => setActiveSheet(null)}
            className={`flex flex-col items-center justify-center py-2.5 min-h-[60px] text-[11px] font-medium transition ${
              isHomeActive ? 'text-[#F4DDA8] border-t-2 border-[#C6A464]' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Home className="w-5 h-5 mb-0.5" />
            <span>Home</span>
          </Link>

          <button
            type="button"
            onClick={() => setActiveSheet((cur) => (cur === 'category' ? null : 'category'))}
            className={`flex flex-col items-center justify-center py-2.5 min-h-[60px] text-[11px] font-medium transition cursor-pointer ${
              isCategoryActive ? 'text-[#F4DDA8] border-t-2 border-[#C6A464]' : 'text-slate-300 hover:text-white'
            }`}
          >
            <LayoutGrid className="w-5 h-5 mb-0.5" />
            <span>Category</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet((cur) => (cur === 'updates' ? null : 'updates'))}
            className={`relative flex flex-col items-center justify-center py-2.5 min-h-[60px] text-[11px] font-medium transition cursor-pointer ${
              isUpdatesActive ? 'text-[#F4DDA8] border-t-2 border-[#C6A464]' : 'text-slate-300 hover:text-white'
            }`}
          >
            <div className="relative">
              <Bell className="w-5 h-5 mb-0.5" />
              {updatesCount > 0 && (
                <span className="absolute -top-1 -right-2 px-1 rounded-full bg-[#C6A464] text-[#161E2E] text-[9px] font-bold leading-tight">
                  {updatesCount > 9 ? '9+' : updatesCount}
                </span>
              )}
            </div>
            <span>Updates</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet((cur) => (cur === 'account' ? null : 'account'))}
            className={`flex flex-col items-center justify-center py-2.5 min-h-[60px] text-[11px] font-medium transition cursor-pointer ${
              isAccountActive ? 'text-[#F4DDA8] border-t-2 border-[#C6A464]' : 'text-slate-300 hover:text-white'
            }`}
          >
            <UserCircle className="w-5 h-5 mb-0.5" />
            <span>Account</span>
          </button>
        </div>
      </nav>

      <AuthDialog
        open={authMode !== null}
        onClose={() => setAuthMode(null)}
        defaultMode={authMode || 'signin'}
      />
      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
