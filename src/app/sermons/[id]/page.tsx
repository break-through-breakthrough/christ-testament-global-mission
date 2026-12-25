import React from 'react';
import type { Metadata } from 'next';
import { permanentRedirect } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { SmartAppBanner } from '@/components/SmartAppBanner';
import { getSermonWithAccess } from '@/lib/media-server';
import { buildMediaSharePath, buildMediaShareUrl, toAbsoluteHttpsUrl } from '@/lib/site-config';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const resolved = await getSermonWithAccess(id);
  const slugOrId = resolved.sermon?.custom_slug || resolved.sermon?.id || id;
  const shareUrl = buildMediaShareUrl('sermon', slugOrId);
  const img = toAbsoluteHttpsUrl('/icon-512.png');

  if (!resolved.canView || !resolved.sermon) {
    return {
      title: 'CTGM Sermon | Christ Testament Global Mission',
      description: 'Sign in to access this ministry teaching on Christ Testament Global Mission.',
      openGraph: {
        title: 'CTGM Sermon',
        description: 'Christ Testament Global Mission Teaching Library',
        url: shareUrl,
        siteName: 'Christ Testament Global Mission',
        images: [{ url: img, width: 512, height: 512, alt: 'CTGM' }],
      },
    };
  }

  const s = resolved.sermon;
  const desc = s.description || `${s.preacher} · ${s.bible_reference || s.category}`;
  return {
    title: `${s.title} | Christ Testament Global Mission`,
    description: desc,
    openGraph: {
      title: s.title,
      description: desc,
      url: shareUrl,
      type: 'article',
      siteName: 'Christ Testament Global Mission',
      images: [{ url: img, width: 512, height: 512, alt: s.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: s.title,
      description: desc,
      images: [img],
    },
  };
}

export default async function SermonSharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const resolved = await getSermonWithAccess(id);

  if (resolved.redirectToSlug) {
    permanentRedirect(buildMediaSharePath('sermon', resolved.redirectToSlug));
  }

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Breadcrumbs
          items={[{ label: 'Sermons', href: '/sermons' }, { label: resolved.sermon?.title || 'Sermon' }]}
          backHref="/sermons"
          backLabel="Back to Sermons"
        />

        {resolved.sermon && (
          <SmartAppBanner
            contentPath={buildMediaSharePath('sermon', resolved.sermon.custom_slug || resolved.sermon.id)}
            contentTitle={resolved.sermon.title}
          />
        )}

        {!resolved.canView || !resolved.sermon ? (
          <div className="ctgm-surface border rounded-lg p-10 text-center space-y-2">
            <h1 className="font-serif-editorial text-2xl font-semibold">Sermon Not Available</h1>
            <p className="text-sm ctgm-muted">This sermon link may be restricted or unpublished.</p>
          </div>
        ) : (
          <article className="ctgm-surface border rounded-lg p-6 sm:p-8 space-y-5">
            <div className="space-y-1.5 border-b pb-5" style={{ borderColor: 'var(--ctgm-border)' }}>
              <div className="text-xs font-mono-data uppercase tracking-wider ctgm-muted">
                {resolved.sermon.category} · {resolved.sermon.sermon_date}
              </div>
              <h1 className="font-serif-editorial text-3xl sm:text-4xl font-semibold">
                {resolved.sermon.title}
              </h1>
              <div className="text-sm font-medium" style={{ color: 'var(--ctgm-secondary)' }}>
                {resolved.sermon.preacher}
                {resolved.sermon.bible_reference ? ` · ${resolved.sermon.bible_reference}` : ''}
              </div>
            </div>

            {resolved.sermon.description && (
              <p className="text-sm leading-relaxed">{resolved.sermon.description}</p>
            )}

            <div className="flex flex-wrap gap-2 text-xs">
              {resolved.sermon.youtube_url && (
                <a
                  href={resolved.sermon.youtube_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded ctgm-btn-primary font-semibold"
                >
                  Watch on YouTube
                </a>
              )}
              {resolved.sermon.facebook_url && (
                <a
                  href={resolved.sermon.facebook_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded border ctgm-surface-alt font-semibold"
                >
                  Watch on Facebook
                </a>
              )}
              {resolved.sermon.audio_url && (
                <a
                  href={resolved.sermon.audio_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded ctgm-btn-accent font-semibold"
                >
                  Listen Audio
                </a>
              )}
            </div>

            {resolved.sermon.sermon_notes && (
              <div className="ctgm-surface-alt border rounded p-5 space-y-2">
                <h2 className="font-serif-editorial text-xl font-semibold">Sermon Notes</h2>
                <p className="text-sm whitespace-pre-line leading-relaxed">
                  {resolved.sermon.sermon_notes}
                </p>
              </div>
            )}
          </article>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
