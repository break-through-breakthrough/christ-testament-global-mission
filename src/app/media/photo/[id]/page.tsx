import React from 'react';
import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { getMediaItemWithAccess } from '@/lib/media-server';
import { buildMediaSharePath, buildMediaShareUrl, toAbsoluteHttpsUrl } from '@/lib/site-config';
import { PhotoShareLanding } from '@/components/PhotoShareLanding';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const resolved = await getMediaItemWithAccess(id, 'image');
  const slugOrId = resolved.item?.custom_slug || resolved.item?.id || id;
  const shareUrl = buildMediaShareUrl('photo', slugOrId);

  if (!resolved.canView || !resolved.item) {
    const fallbackImg = toAbsoluteHttpsUrl('/icon-512.png');
    return {
      title: 'Members-Only Photograph | Christ Testament Global Mission',
      description: 'Sign in as a registered CTGM member to view this photograph.',
      openGraph: {
        title: 'CTGM Members-Only Photograph',
        description: 'Sign in to Christ Testament Global Mission to view.',
        url: shareUrl,
        type: 'website',
        siteName: 'Christ Testament Global Mission',
        images: [{ url: fallbackImg, width: 512, height: 512, alt: 'Christ Testament Global Mission' }],
      },
      twitter: {
        card: 'summary',
        title: 'CTGM Members-Only Photograph',
        description: 'Sign in to Christ Testament Global Mission to view.',
        images: [fallbackImg],
      },
    };
  }

  const item = resolved.item;
  const photoUrl = toAbsoluteHttpsUrl(optimizeCloudinaryUrl(item.media_url, { width: 1200 }) || '/icon-512.png');
  const desc = item.caption || `View "${item.title}" from Christ Testament Global Mission.`;

  return {
    title: `${item.title} | Christ Testament Global Mission`,
    description: desc,
    openGraph: {
      title: item.title,
      description: desc,
      url: shareUrl,
      type: 'website',
      siteName: 'Christ Testament Global Mission',
      images: [{ url: photoUrl, width: 1200, height: 630, alt: item.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: item.title,
      description: desc,
      images: [photoUrl],
    },
  };
}

export default async function PhotoSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const resolved = await getMediaItemWithAccess(id, 'image');

  if (resolved.redirectToSlug) {
    permanentRedirect(buildMediaSharePath('photo', resolved.redirectToSlug));
  }

  return (
    <PhotoShareLanding
      photoId={resolved.item?.id || id}
      initialStatus={resolved.status}
      visibility={resolved.visibility}
      canView={resolved.canView}
      canShare={resolved.canShare}
      canDownload={resolved.canDownload}
      item={resolved.item}
    />
  );
}
