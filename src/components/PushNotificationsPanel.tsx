'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, CheckCircle2, Smartphone } from 'lucide-react';
import { DEFAULT_NOTIFICATION_PREFERENCES, type NotificationItem, type NotificationPreferences } from '@/lib/types';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const PREF_LABELS: Array<{ key: keyof NotificationPreferences; label: string }> = [
  { key: 'announcements', label: 'Ministry announcements & updates' },
  { key: 'devotions', label: 'Daily morning devotions' },
  { key: 'sermons', label: 'New sermons & Bible teachings' },
  { key: 'events', label: 'Upcoming events & mission programmes' },
  { key: 'prayer_reminders', label: 'Prayer meeting reminders' },
  { key: 'messages', label: 'New direct messages & replies' },
  { key: 'leadership_notices', label: 'Important leadership notices & role alerts' },
];

export function PushNotificationsPanel() {
  const [supported, setSupported] = useState(false);
  const [isIosBrowser, setIsIosBrowser] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);
  const [history, setHistory] = useState<NotificationItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications?scope=member', { cache: 'no-store' });
      const data = await res.json();
      if (data.vapidPublicKey) setVapidPublicKey(data.vapidPublicKey);
      if (data.preferences) setPrefs({ ...DEFAULT_NOTIFICATION_PREFERENCES, ...data.preferences });
      setHistory(data.notifications || []);
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    loadNotifications();

    if (typeof window === 'undefined') return;
    const hasPush = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
    setSupported(hasPush);

    const ua = window.navigator.userAgent.toLowerCase();
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsIosBrowser(/iphone|ipad|ipod/.test(ua) && !standalone);

    if ('Notification' in window) {
      setPermission(Notification.permission);
    }

    if (hasPush) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setIsSubscribed(Boolean(sub)))
        .catch(() => {});
    }
  }, [loadNotifications]);

  const enablePushOnDevice = async () => {
    setBusy(true);
    setStatusMsg('');
    try {
      if (!supported) {
        throw new Error(
          isIosBrowser
            ? 'On iPhone/iPad, tap Share -> Add to Home Screen first, then open the installed CTGM app to enable push alerts.'
            : 'Push notifications require a modern mobile or desktop browser.'
        );
      }

      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') {
        throw new Error('Notification permission was declined. Enable notifications in your phone/browser settings.');
      }

      if (!vapidPublicKey) {
        throw new Error('Notification server key is not initialized yet. Try saving preferences after connecting Neon.');
      }

      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
        });
      }

      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'subscribe',
          subscription: sub.toJSON(),
          preferences: prefs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to subscribe device.');
      setIsSubscribed(true);
      setStatusMsg('Phone push alerts enabled. You will receive updates even when the app is closed.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to enable push notifications.');
    } finally {
      setBusy(false);
    }
  };

  const disablePushOnDevice = async () => {
    setBusy(true);
    setStatusMsg('');
    try {
      let endpoint = '';
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          endpoint = sub.endpoint;
          await sub.unsubscribe().catch(() => {});
        }
      }
      await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unsubscribe', endpoint }),
      });
      setIsSubscribed(false);
      setStatusMsg('Mobile push alerts paused for this device.');
    } finally {
      setBusy(false);
    }
  };

  const savePreferences = async (nextPrefs: NotificationPreferences) => {
    setPrefs(nextPrefs);
    setBusy(true);
    try {
      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'preferences',
          notificationsEnabled: true,
          preferences: nextPrefs,
        }),
      });
      if (res.ok) {
        setStatusMsg('Notification preferences saved.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ctgm-surface border rounded p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-serif-editorial text-xl font-semibold flex items-center gap-2">
            <Bell className="w-4 h-4" style={{ color: 'var(--ctgm-secondary)' }} />
            Mobile Push Alerts
          </h2>
          <p className="text-xs ctgm-muted mt-0.5">
            Receive devotions, announcements, events, and leadership notices directly on your phone.
          </p>
        </div>
        {isSubscribed ? (
          <button
            type="button"
            disabled={busy}
            onClick={disablePushOnDevice}
            className="px-3 py-1.5 rounded border border-red-300 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BellOff className="w-3.5 h-3.5" /> Disable Alerts
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={enablePushOnDevice}
            className="px-3.5 py-2 rounded ctgm-btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" /> Enable Phone Alerts
          </button>
        )}
      </div>

      {isIosBrowser && (
        <div className="p-3 rounded border ctgm-surface-alt text-xs leading-relaxed">
          <strong>iPhone / iPad Notice:</strong> To receive Web Push notifications on iOS Safari (16.4+), tap{' '}
          <strong>Share</strong> &rarr; <strong>Add to Home Screen</strong>, then open the installed CTGM icon and
          enable alerts here.
        </div>
      )}

      {statusMsg && (
        <div className="p-2.5 rounded border ctgm-surface-alt text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--ctgm-secondary)' }} />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="text-[11px] ctgm-muted">
        Device Status: <strong>{isSubscribed ? 'Subscribed' : permission === 'denied' ? 'Blocked in browser settings' : 'Not yet subscribed'}</strong>
      </div>

      <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--ctgm-border)' }}>
        <div className="text-xs font-semibold uppercase tracking-wider ctgm-muted">Alert Categories</div>
        <div className="space-y-1.5">
          {PREF_LABELS.map((item) => (
            <label key={item.key} className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={prefs[item.key]}
                disabled={busy}
                onChange={(e) => savePreferences({ ...prefs, [item.key]: e.target.checked })}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-2 border-t pt-3" style={{ borderColor: 'var(--ctgm-border)' }}>
        <div className="text-xs font-semibold uppercase tracking-wider ctgm-muted">
          Recent Notification History ({history.length})
        </div>
        {history.length === 0 ? (
          <p className="text-xs ctgm-muted">No ministry notifications recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {history.map((item) => (
              <Link
                key={item.id}
                href={item.target_url || '/'}
                className="block ctgm-surface-alt border rounded p-2.5 text-xs hover:opacity-90 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{item.title}</span>
                  <span className="text-[10px] uppercase ctgm-muted">{item.category.replace('_', ' ')}</span>
                </div>
                <p className="ctgm-muted mt-0.5 line-clamp-2">{item.body}</p>
                <div className="text-[10px] ctgm-muted mt-1">
                  {new Date(item.created_at).toLocaleString()}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
