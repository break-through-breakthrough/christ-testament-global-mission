import React from 'react';
import type { Metadata } from 'next';
import { dbQueryOne, isDatabaseConfigured } from '@/lib/db';
import { getSessionUserProfile } from '@/lib/auth-server';
import { isLeadershipRole } from '@/lib/permissions';
import { getCloudinaryVideoThumbnailUrl, optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { isUuidLike } from '@/lib/slugs';
import { getSiteBaseUrl, toAbsoluteHttpsUrl } from '@/lib/site-config';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { SmartAppBanner } from '@/components/SmartAppBanner';
import { DailyPostCard } from '@/components/DailyPostCard';
import type { UpdatePost } from '@/lib/types';

export const dynamic = 'force-dynamic';

async function loadPost(identifier: string): Promise<{ post: UpdatePost | null; canView: boolean }> {
  if (!isDatabaseConfigured() || !identifier) return { post: null, canView: false };
  const clean = decodeURIComponent(String(identifier).trim());
  let post: (UpdatePost & Record<string, unknown>) | null = null;
  try {
    post = isUuidLike(clean)
      ? await dbQueryOne<UpdatePost & Record<string, unknown>>(
          `select * from public.updates where id = $1 limit 1`,
          [clean]
        )
      : await dbQueryOne<UpdatePost & Record<string, unknown>>(
          `select * from public.updates where lower(custom_slug) = lower($1) limit 1`,
          [clean]
        );
  } catch {
    return { post: null, canView: false };
  }
  if (!post) return { post: null, canView: false };

  const user = await getSessionUserProfile();
  const isLeader = isLeadershipRole(user?.role);
  const isPublic = post.status === 'published' && new Date(post.publish_at) <= new Date();
  if (!isLeader && !isPublic) {
    return { post: null, canView: false };
  }
  return { post, canView: true };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const { post, canView } = await loadPost(id);
  const base = getSiteBaseUrl();
  const url = `${base}/updates/${encodeURIComponent(post?.custom_slug || post?.id || id)}`;
  const fallbackImg = toAbsoluteHttpsUrl('/icon-512.png');

  if (!canView || !post) {
    return {
      title: 'CTGM Daily Post | Christ Testament Global Mission',
      description: 'Sign in or visit Christ Testament Global Mission for ministry updates.',
      openGraph: {
        title: 'CTGM Daily Post',
        description: 'Christ Testament Global Mission Daily Post',
        url,
        type: 'article',
        images: [{ url: fallbackImg, width: 512, height: 512, alt: 'CTGM' }],
      },
    };
  }

  const photos = Array.isArray(post.photos) ? post.photos.filter(Boolean) : [];
  const rawPreview =
    optimizeCloudinaryUrl(post.thumbnail_url, { width: 1200 }) ||
    (photos[0] ? optimizeCloudinaryUrl(photos[0], { width: 1200 }) : '') ||
    (post.video_url ? getCloudinaryVideoThumbnailUrl(post.video_url, 1200) : '');
  const image = toAbsoluteHttpsUrl(rawPreview || '/icon-512.png');
  const desc = post.body.slice(0, 180);

  return {
    title: `${post.title} | Christ Testament Global Mission`,
    description: desc,
    openGraph: {
      title: post.title,
      description: desc,
      url,
      type: 'article',
      siteName: 'Christ Testament Global Mission',
      images: [{ url: image, width: 1200, height: 630, alt: post.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: desc,
      images: [image],
    },
  };
}

export default async function DailyPostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { post, canView } = await loadPost(id);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Breadcrumbs
          items={[{ label: 'Updates & Daily Posts', href: '/updates' }, { label: post?.title || 'Daily Post' }]}
          backHref="/updates"
          backLabel="All Updates"
        />

        {post && canView && (
          <SmartAppBanner
            contentPath={`/updates/${encodeURIComponent(post.custom_slug || post.id)}`}
            contentTitle={post.title}
          />
        )}

        {!post || !canView ? (
          <div className="ctgm-surface border rounded-lg p-10 text-center space-y-2">
            <h1 className="font-serif-editorial text-2xl font-semibold">Daily Post Not Available</h1>
            <p className="text-sm ctgm-muted">This post may be a draft, scheduled, or restricted to leadership.</p>
          </div>
        ) : (
          <DailyPostCard post={post} showComments />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
