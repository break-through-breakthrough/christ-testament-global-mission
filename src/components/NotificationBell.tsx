'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { usePortal } from './PortalContext';
import { formatEatDateTime } from '@/lib/event-status';

interface BellNotification {
  id: string;
  title: string;
  body: string;
  category: string;
  target_url?: string | null;
  thumbnail_url?: string | null;
  cta_label?: string | null;
  is_read?: boolean;
  created_at: string;
}

export function NotificationBell() {
  const { user } = usePortal();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<BellNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const ref = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.notifications)) setItems(data.notifications);
      setUnreadCount(Number(data.unreadCount || 0));
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [load, user?.id]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const markRead = async (id: string) => {
    if (!user) return;
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_read', notificationId: id }),
    }).catch(() => {});
  };

  const markAllRead = async () => {
    if (!user) return;
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
    await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_all_read' }),
    }).catch(() => {});
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) load();
        }}
        aria-label="Open notifications"
        title="Notifications & New Updates"
        className="relative p-2 rounded border border-white/15 text-slate-200 hover:text-white hover:border-[#C6A464] hover:bg-white/10 transition cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#C6A464] text-[#161E2E] text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          className="absolute right-0 mt-2 w-80 sm:w-96 ctgm-surface border rounded-lg shadow-2xl z-50 overflow-hidden text-left"
          style={{ color: 'var(--ctgm-text)' }}
        >
          <div className="px-4 py-3 border-b flex items-center justify-between gap-2" style={{ borderColor: 'var(--ctgm-border)' }}>
            <div className="font-semibold text-xs uppercase tracking-wider">
              Updates &amp; Notifications
              {unreadCount > 0 && <span className="ml-1.5 text-[#8B6F3E]">({unreadCount} unread)</span>}
            </div>
            {user && unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-[11px] font-semibold inline-flex items-center gap-1 underline cursor-pointer"
                style={{ color: 'var(--ctgm-accent)' }}
              >
                <CheckCheck className="w-3 h-3" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y" style={{ borderColor: 'var(--ctgm-border)' }}>
            {items.length === 0 ? (
              <div className="p-6 text-center text-xs ctgm-muted">No notifications yet.</div>
            ) : (
              items.slice(0, 12).map((n) => (
                <Link
                  key={n.id}
                  href={n.target_url || '/updates'}
                  onClick={() => {
                    if (user && !n.is_read) markRead(n.id);
                    setOpen(false);
                  }}
                  className={`block px-4 py-3 hover:opacity-90 transition ${
                    user && !n.is_read ? 'bg-[#8B6F3E]/8' : ''
                  }`}
                >
                  <div className="flex gap-2.5 items-start">
                    {n.thumbnail_url && (
                      <img
                        src={n.thumbnail_url}
                        alt=""
                        className="w-11 h-11 rounded object-cover border shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{n.title}</span>
                        {user && !n.is_read && <span className="w-2 h-2 rounded-full bg-[#8B6F3E] shrink-0" />}
                      </div>
                      <p className="text-[11px] ctgm-muted line-clamp-2">{n.body}</p>
                      <div className="text-[10px] font-mono-data ctgm-muted pt-0.5">
                        {formatEatDateTime(n.created_at)}
                      </div>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>

          <Link
            href="/updates"
            onClick={() => setOpen(false)}
            className="block px-4 py-2.5 text-center text-xs font-semibold border-t ctgm-surface-alt hover:underline"
            style={{ borderColor: 'var(--ctgm-border)' }}
          >
            View All Updates
          </Link>
        </div>
      )}
    </div>
  );
}
