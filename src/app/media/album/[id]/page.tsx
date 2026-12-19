import React from 'react';
import type { Metadata } from 'next';
import { optimizeCloudinaryUrl } from '@/lib/cloudinary-url';
import { getAlbumWithAccess } from '@/lib/media-server';
import { buildMediaShareUrl } from '@/lib/site-config';
import { AlbumShareView } from '@/components/AlbumShareView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const resolved = await getAlbumWithAccess(id);
  const shareUrl = buildMediaShareUrl('album', id);

  if (!resolved.canView || !resolved.album) {
    return {
      title: 'Members-Only Group Photos | Christ Testament Global Mission',
      description: 'Sign in as a registered CTGM member to view this group photo album.',
      openGraph: {
        title: 'CTGM Group Photos Album',
        description: 'Sign in to Christ Testament Global Mission to view these group photographs.',
        url: shareUrl,
        siteName: 'Christ Testament Global Mission',
        images: [{ url: '/icon-512.png', width: 512, height: 512, alt: 'Christ Testament Global Mission' }],
      },
    };
  }

  const album = resolved.album;
  const cover =
    optimizeCloudinaryUrl(album.cover_url || resolved.photos[0]?.media_url, { width: 1200 }) || '/icon-512.png';
  const desc = album.description || `View ${resolved.photos.length} photographs from ${album.title} on CTGM.`;

  return {
    title: `${album.title} · Group Photos | Christ Testament Global Mission`,
    description: desc,
    openGraph: {
      title: album.title,
      description: desc,
      url: shareUrl,
      type: 'website',
      siteName: 'Christ Testament Global Mission',
      images: [{ url: cover, alt: album.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: album.title,
      description: desc,
      images: [cover],
    },
  };
}

export default async function AlbumSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const resolved = await getAlbumWithAccess(id);

  return (
    <AlbumShareView
      albumId={id}
      initialStatus={resolved.status}
      visibility={resolved.visibility}
      canView={resolved.canView}
      canShare={resolved.canShare}
      canDownload={resolved.canDownload}
      album={resolved.album}
      photos={resolved.photos}
    />
  );
}
