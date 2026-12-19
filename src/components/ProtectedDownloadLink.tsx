'use client';

import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { usePortal } from './PortalContext';
import { AuthDialog } from './AuthDialog';

export function ProtectedDownloadLink({
  href,
  className = '',
  children,
  stopPropagation = false,
  title,
  kind = 'media',
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
  stopPropagation?: boolean;
  title?: string;
  kind?: 'photo' | 'album' | 'media';
}) {
  const { user } = usePortal();
  const [promptOpen, setPromptOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  const currentRedirect =
    typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}`
      : '/media';

  if (user) {
    return (
      <a
        href={href}
        download
        title={title}
        onClick={(e) => {
          if (stopPropagation) e.stopPropagation();
        }}
        className={className}
      >
        {children}
      </a>
    );
  }

  return (
    <>
      <button
        type="button"
        title={title || 'Sign in to download'}
        onClick={(e) => {
          if (stopPropagation) e.stopPropagation();
          setPromptOpen(true);
        }}
        className={`${className} cursor-pointer`}
      >
        {children}
      </button>

      {promptOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation();
            setPromptOpen(false);
          }}
        >
          <div
            className="ctgm-surface border rounded-lg max-w-sm w-full p-6 space-y-4 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto w-11 h-11 rounded-full ctgm-surface-alt border flex items-center justify-center">
              <Lock className="w-5 h-5 text-[#8B6F3E]" />
            </div>
            <h3 className="font-serif-editorial text-2xl font-semibold">
              {kind === 'photo' || kind === 'album' ? 'Members-Only Photo Download' : 'Sign in to download.'}
            </h3>
            <p className="text-xs ctgm-muted leading-relaxed">
              {kind === 'photo' || kind === 'album'
                ? 'Sign in to download this photo. Only registered CTGM members can download photographs.'
                : 'You can browse all published CTGM content freely, but you must register or sign in to download files, videos, photographs, or albums.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPromptOpen(false);
                  setAuthOpen(true);
                }}
                className="flex-1 px-4 py-2.5 rounded ctgm-btn-primary text-xs font-semibold uppercase tracking-wider cursor-pointer"
              >
                Register / Sign In
              </button>
              <button
                type="button"
                onClick={() => setPromptOpen(false)}
                className="flex-1 px-4 py-2.5 rounded border ctgm-surface text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <AuthDialog
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        defaultMode="signin"
        redirectTo={currentRedirect}
        lockToMemberPortal
      />
    </>
  );
}
