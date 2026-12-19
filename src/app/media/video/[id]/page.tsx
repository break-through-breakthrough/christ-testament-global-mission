import React from 'react';
import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { getCloudinaryVideoThumbnailUrl, optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { getMediaItemWithAccess } from '@/lib/media-server';
import { buildMediaSharePath, buildMediaShareUrl, toAbsoluteHttpsUrl } from '@/lib/site-config';
import { VideoShareLanding } from '@/components/VideoShareLanding';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const resolved = await getMediaItemWithAccess(id, 'video');
  const slugOrId = resolved.item?.custom_slug || resolved.item?.id || id;
  const shareUrl = buildMediaShareUrl('video', slugOrId);

  if (!resolved.canView || !resolved.item) {
    const fallbackImg = toAbsoluteHttpsUrl('/icon-512.png');
    return {
      title: 'Members-Only Ministry Video | Christ Testament Global Mission',
      description: 'Sign in as a registered CTGM member to watch this ministry video.',
      openGraph: {
        title: 'CTGM Members-Only Video',
        description: 'Open in Christ Testament Global Mission to sign in and watch.',
        url: shareUrl,
        type: 'website',
        siteName: 'Christ Testament Global Mission',
        images: [{ url: fallbackImg, width: 512, height: 512, alt: 'Christ Testament Global Mission' }],
      },
      twitter: {
        card: 'summary',
        title: 'CTGM Members-Only Video',
        description: 'Sign in to Christ Testament Global Mission to watch.',
        images: [fallbackImg],
      },
    };
  }

  const item = resolved.item;
  const previewThumb = toAbsoluteHttpsUrl(
    optimizeCloudinaryUrl(item.thumbnail_url, { width: 1200 }) ||
      getCloudinaryVideoThumbnailUrl(item.media_url, 1200) ||
      '/icon-512.png'
  );
  const desc = item.caption || `Watch "${item.title}" on Christ Testament Global Mission.`;

  return {
    title: `${item.title} | Christ Testament Global Mission`,
    description: desc,
    openGraph: {
      title: item.title,
      description: desc,
      url: shareUrl,
      type: 'video.other',
      siteName: 'Christ Testament Global Mission',
      images: [{ url: previewThumb, width: 1200, height: 630, alt: item.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: item.title,
      description: desc,
      images: [previewThumb],
    },
  };
}

export default async function VideoSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const resolved = await getMediaItemWithAccess(id, 'video');

  if (resolved.redirectToSlug) {
    permanentRedirect(buildMediaSharePath('video', resolved.redirectToSlug));
  }

  return (
    <VideoShareLanding
      videoId={resolved.item?.id || id}
      initialStatus={resolved.status}
      visibility={resolved.visibility}
      canView={resolved.canView}
      canShare={resolved.canShare}
      canDownload={resolved.canDownload}
      item={resolved.item}
    />
  );
}
