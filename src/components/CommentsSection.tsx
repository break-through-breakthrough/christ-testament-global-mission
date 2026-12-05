'use client';

import React, { useState } from 'react';
import { usePortal } from './PortalContext';

export function CommentsSection({
  targetType,
  targetId,
}: {
  targetType: 'event' | 'sermon' | 'update' | 'post';
  targetId: string;
}) {
  const { comments, user } = usePortal();
  const [authorName, setAuthorName] = useState(user?.full_name || '');
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const approvedComments = comments.filter(
    (c) => c.target_type === targetType && c.target_id === targetId && c.status === 'approved'
  );
  const topLevel = approvedComments.filter((c) => !c.parent_id);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const res = await fetch('/api/public/engage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'comment',
        target_type: targetType,
        target_id: targetId,
        parent_id: replyTo,
        author_name: authorName || user?.full_name || '',
        body,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Unable to submit comment.');
    } else {
      setBody('');
      setReplyTo(null);
      setNotice(data.message || 'Comment submitted for moderation.');
    }
  };

  const handleReport = async (commentId: string) => {
    await fetch('/api/public/engage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'report_comment', commentId }),
    });
    setNotice('Comment flagged for moderator review.');
  };

  return (
    <div className="space-y-4 pt-4 border-t" style={{ borderColor: 'var(--ctgm-border)' }}>
      <h4 className="font-serif-editorial text-lg font-semibold">
        Comments ({approvedComments.length})
      </h4>

      {notice && <div className="p-2.5 rounded border ctgm-surface-alt text-xs">{notice}</div>}
      {error && <div className="p-2.5 rounded border border-red-300 bg-red-50 text-red-800 text-xs">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-2.5">
        {replyTo && (
          <div className="text-xs ctgm-muted flex items-center justify-between">
            <span>Replying to comment</span>
            <button type="button" onClick={() => setReplyTo(null)} className="underline cursor-pointer">
              Cancel reply
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            required
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Your Name"
            className="px-3 py-2 rounded border ctgm-surface text-xs"
          />
          <input
            type="text"
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Share an encouraging comment (moderated)..."
            className="sm:col-span-2 px-3 py-2 rounded border ctgm-surface text-xs"
          />
        </div>
        <button type="submit" className="px-4 py-1.5 rounded ctgm-btn-primary text-xs font-semibold cursor-pointer">
          Submit Comment
        </button>
      </form>

      <div className="space-y-2.5">
        {topLevel.map((c) => {
          const replies = approvedComments.filter((r) => r.parent_id === c.id);
          return (
            <div key={c.id} className="p-3 rounded border ctgm-surface-alt space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{c.author_name}</span>
                <span className="ctgm-muted font-mono-data">
                  {new Date(c.created_at).toLocaleDateString()}
                </span>
              </div>
              <p className="leading-relaxed">{c.body}</p>
              <div className="flex gap-3 text-[11px] ctgm-muted">
                <button type="button" onClick={() => setReplyTo(c.id)} className="hover:underline cursor-pointer">
                  Reply
                </button>
                <button type="button" onClick={() => handleReport(c.id)} className="hover:underline cursor-pointer">
                  Report
                </button>
              </div>

              {replies.length > 0 && (
                <div className="pl-4 border-l space-y-2 mt-2" style={{ borderColor: 'var(--ctgm-border)' }}>
                  {replies.map((r) => (
                    <div key={r.id} className="space-y-0.5">
                      <div className="font-semibold">{r.author_name}</div>
                      <p className="ctgm-muted">{r.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
