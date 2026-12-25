'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Calendar, ExternalLink, Share2 } from 'lucide-react';
import { ShareSheet } from './ShareSheet';
import { CommentsSection } from './CommentsSection';
import { getCloudinaryVideoThumbnailUrl, optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { formatEatDateTime } from '@/lib/event-status';
import { getSiteBaseUrl } from '@/lib/site-config';
import type { UpdatePost } from '@/lib/types';

export function DailyPostCard({
  post,
  showComments = false,
  compact = false,
}: {
  post: UpdatePost;
  showComments?: boolean;
  compact?: boolean;
}) {
  const [shareOpen, setShareOpen] = useState(false);

  const photos = Array.isArray(post.photos) ? post.photos.filter(Boolean) : [];
  const hasVideo = Boolean(post.video_url) && post.media_mode === 'video';
  const posterUrl =
    optimizeCloudinaryUrl(post.thumbnail_url, { width: 960 }) ||
    (post.video_url ? getCloudinaryVideoThumbnailUrl(post.video_url, 960) : '') ||
    undefined;

  const postPath = `/updates/${encodeURIComponent(post.custom_slug || post.id)}`;
  const origin = typeof window !== 'undefined' ? window.location.origin : getSiteBaseUrl();
  const shareUrl = `${origin}${postPath}`;

  return (
    <article className="ctgm-surface border rounded-lg overflow-hidden shadow-xs">
      {hasVideo && post.video_url ? (
        <div className="bg-black">
          <video
            src={post.video_url}
            poster={posterUrl}
            controls
            playsInline
            preload="metadata"
            className="w-full max-h-[420px] object-contain mx-auto"
          />
        </div>
      ) : photos.length === 1 ? (
        <Link href={postPath} className="block bg-black/5">
          <img
            src={optimizeCloudinaryUrl(photos[0], { width: 1200 })}
            alt={post.title}
            className={`w-full object-cover ${compact ? 'h-48' : 'max-h-[420px]'}`}
          />
        </Link>
      ) : photos.length > 1 ? (
        <div className="grid grid-cols-2 gap-1 bg-black/5">
          {photos.slice(0, 4).map((url, idx) => (
            <Link key={url + idx} href={postPath} className="block overflow-hidden">
              <img
                src={optimizeCloudinaryUrl(url, { width: 640 })}
                alt={`${post.title} (${idx + 1})`}
                className="w-full h-40 object-cover hover:scale-105 transition"
              />
            </Link>
          ))}
        </div>
      ) : null}

      <div className="p-5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--ctgm-secondary)' }}>
            {post.category}
          </span>
          <span className="font-mono-data ctgm-muted inline-flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatEatDateTime(post.publish_at)}
          </span>
        </div>

        <Link href={postPath} className="block hover:underline">
          <h3 className={`font-serif-editorial font-semibold ${compact ? 'text-xl' : 'text-2xl'}`}>
            {post.title}
          </h3>
        </Link>

        {post.bible_reference && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border ctgm-surface-alt text-[11px] font-medium">
            <BookOpen className="w-3.5 h-3.5 text-[#8B6F3E]" />
            <span>{post.bible_reference}</span>
          </div>
        )}

        <p className={`text-xs sm:text-sm ctgm-muted leading-relaxed whitespace-pre-line ${compact ? 'line-clamp-3' : ''}`}>
          {post.body}
        </p>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t text-xs" style={{ borderColor: 'var(--ctgm-border)' }}>
          <Link
            href={postPath}
            className="inline-flex items-center gap-1 font-semibold hover:underline"
            style={{ color: 'var(--ctgm-secondary)' }}
          >
            Open Full Post <ExternalLink className="w-3 h-3" />
          </Link>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="px-3 py-1.5 rounded ctgm-btn-primary font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" /> Share
          </button>
        </div>

        {showComments && post.allow_comments !== false && (
          <div className="pt-2">
            <CommentsSection targetType="update" targetId={post.id} />
          </div>
        )}
      </div>

      <ShareSheet
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={post.title}
        description={post.body.slice(0, 160)}
        shareUrl={shareUrl}
        kindLabel="Daily Post"
      />
    </article>
  );
}
