'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, Send } from 'lucide-react';
import type { NotificationCategory } from '@/lib/types';

interface SentNotificationRow {
  id: string;
  title: string;
  body: string;
  category: string;
  target_url: string;
  audience: string;
  sender_name?: string | null;
  delivered_count: number;
  created_at: string;
}

interface MemberChoice {
  id: string;
  full_name: string;
  email: string;
  role: string;
}

const CATEGORIES: Array<{ value: NotificationCategory; label: string }> = [
  { value: 'announcements', label: 'Ministry Announcement' },
  { value: 'devotions', label: 'Morning Devotion' },
  { value: 'sermons', label: 'Sermon / Bible Teaching' },
  { value: 'events', label: 'Upcoming Event / Mission' },
  { value: 'prayer_reminders', label: 'Prayer Meeting Reminder' },
  { value: 'messages', label: 'Direct Message' },
  { value: 'leadership_notices', label: 'Leadership Notice' },
];

export function StudioNotifications({ onSaved }: { onSaved: (msg: string) => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<NotificationCategory>('announcements');
  const [audience, setAudience] = useState<'all' | 'members' | 'leaders' | 'individual'>('all');
  const [recipientUserId, setRecipientUserId] = useState('');
  const [targetUrl, setTargetUrl] = useState('/events');
  const [sending, setSending] = useState(false);

  const [history, setHistory] = useState<SentNotificationRow[]>([]);
  const [stats, setStats] = useState({ activeSubscribers: 0, memberSubscribers: 0, sentCount: 0 });
  const [members, setMembers] = useState<MemberChoice[]>([]);

  const loadData = useCallback(async () => {
    try {
      const [notifRes, usersRes] = await Promise.all([
        fetch('/api/notifications?scope=studio', { cache: 'no-store' }),
        fetch('/api/admin/users', { cache: 'no-store' }),
      ]);
      if (notifRes.ok) {
        const nd = await notifRes.json();
        setHistory(nd.notifications || []);
        if (nd.stats) setStats(nd.stats);
      }
      if (usersRes.ok) {
        const ud = await usersRes.json();
        setMembers(ud.users || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send',
          title,
          body,
          category,
          audience,
          recipientUserId: audience === 'individual' ? recipientUserId : null,
          targetUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to publish push notification.');
      setTitle('');
      setBody('');
      onSaved(
        data.skippedDuplicate
          ? 'Duplicate notification skipped.'
          : `Push alert recorded and sent to ${data.deliveredCount} subscribed device(s).`
      );
      await loadData();
    } catch (err) {
      onSaved(`Error: ${err instanceof Error ? err.message : 'Push alert failed.'}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="ctgm-surface border rounded p-4">
          <div className="text-2xl font-serif-editorial font-semibold">{stats.activeSubscribers}</div>
          <div className="text-xs ctgm-muted">Subscribed Devices</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="text-2xl font-serif-editorial font-semibold">{stats.memberSubscribers}</div>
          <div className="text-xs ctgm-muted">Registered Members Subscribed</div>
        </div>
        <div className="ctgm-surface border rounded p-4">
          <div className="text-2xl font-serif-editorial font-semibold">{stats.sentCount}</div>
          <div className="text-xs ctgm-muted">Total Push Alerts Sent</div>
        </div>
      </div>

      <form onSubmit={handleSend} className="ctgm-surface border rounded p-6 space-y-4">
        <div className="flex items-center gap-2">
          <BellRing className="w-5 h-5" style={{ color: 'var(--ctgm-secondary)' }} />
          <h3 className="font-serif-editorial text-xl font-semibold">Publish Mobile Push Notification</h3>
        </div>
        <p className="text-xs ctgm-muted">
          Send real-time ministry notifications to members&apos; Android and iOS phones. Notifications respect each
          member&apos;s category preferences and deep-link straight to the target page.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Notification Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Evening Prayer & Mission Briefing"
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as NotificationCategory)}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Audience</label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as 'all' | 'members' | 'leaders' | 'individual')}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            >
              <option value="all">All Subscribed Devices</option>
              <option value="members">All Registered Members</option>
              <option value="leaders">Authorized Leaders Only</option>
              <option value="individual">Individual Member</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tap Destination Page</label>
            <select
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            >
              <option value="/">Home Page (/)</option>
              <option value="/scriptures">Daily Scriptures (/scriptures)</option>
              <option value="/sermons">Sermons &amp; Word (/sermons)</option>
              <option value="/events">Events &amp; Updates (/events)</option>
              <option value="/projects">Ministry Projects (/projects)</option>
              <option value="/giving">Giving &amp; Support (/giving)</option>
              <option value="/profile">Member Profile &amp; Notes (/profile)</option>
            </select>
          </div>
        </div>

        {audience === 'individual' && (
          <div>
            <label className="block text-xs font-medium mb-1">Select Member</label>
            <select
              required
              value={recipientUserId}
              onChange={(e) => setRecipientUserId(e.target.value)}
              className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
            >
              <option value="">Choose a member...</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.email})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium mb-1">Notification Message</label>
          <textarea
            required
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a clear message for members' phones..."
            className="w-full px-3 py-2 rounded border ctgm-surface text-xs"
          />
        </div>

        <button
          type="submit"
          disabled={sending}
          className="px-5 py-2.5 rounded ctgm-btn-primary text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
        >
          <Send className="w-3.5 h-3.5" /> {sending ? 'Sending Push Alerts...' : 'Send Push Notification'}
        </button>
      </form>

      <div className="ctgm-surface border rounded p-6 space-y-3">
        <h3 className="font-serif-editorial text-xl font-semibold">Notification Delivery Log</h3>
        {history.length === 0 ? (
          <p className="text-xs ctgm-muted">No notifications sent yet.</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {history.map((n) => (
              <div key={n.id} className="ctgm-surface-alt border rounded p-3 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{n.title}</span>
                  <span className="px-2 py-0.5 rounded border text-[10px]">
                    {n.category} · {n.audience} · {n.delivered_count} delivered
                  </span>
                </div>
                <p className="ctgm-muted">{n.body}</p>
                <div className="text-[11px] ctgm-muted">
                  Target: <code>{n.target_url}</code> · By {n.sender_name || 'CTGM Leadership'} ·{' '}
                  {new Date(n.created_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
