'use client';

import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Smartphone, X } from 'lucide-react';
import { usePortal } from './PortalContext';
import {
  CTGM_ANDROID_PACKAGE,
  CTGM_APP_NAME,
  CTGM_DEFAULT_ANDROID_APP_URL,
  CTGM_DEFAULT_BASE_URL,
} from '@/lib/site-config';

export const DEFERRED_DEEP_LINK_KEY = 'ctgm_deferred_deep_link';

export function SmartAppBanner({
  contentPath,
  contentTitle,
}: {
  contentPath: string;
  contentTitle: string;
}) {
  const { organization } = usePortal();
  const [dismissed, setDismissed] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  const appName = organization.app_config?.app_name?.trim() || CTGM_APP_NAME;
  const androidUrl =
    organization.app_config?.android_app_url?.trim() || CTGM_DEFAULT_ANDROID_APP_URL;
  const iosUrl = organization.app_config?.ios_app_url?.trim() || '';
  const allowFallback = organization.app_config?.website_fallback_enabled !== false;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    // Remember the exact shared content destination for deferred deep linking
    if (!standalone && contentPath.startsWith('/')) {
      try {
        localStorage.setItem(
          DEFERRED_DEEP_LINK_KEY,
          JSON.stringify({
            path: contentPath,
            title: contentTitle,
            savedAt: Date.now(),
          })
        );
      } catch {
        // ignore storage errors
      }
    }
  }, [contentPath, contentTitle]);

  if (isStandalone || dismissed) return null;

  const fullHost = (
    typeof window !== 'undefined' ? window.location.host : new URL(CTGM_DEFAULT_BASE_URL).host
  ).replace(/\/+$/, '');
  const cleanPath = contentPath.startsWith('/') ? contentPath : `/${contentPath}`;
  const androidIntentUrl = `intent://${fullHost}${cleanPath}#Intent;scheme=https;package=${CTGM_ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(
    androidUrl
  )};end`;

  const rememberAndContinue = () => {
    try {
      localStorage.setItem(
        DEFERRED_DEEP_LINK_KEY,
        JSON.stringify({ path: cleanPath, title: contentTitle, savedAt: Date.now() })
      );
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="rounded-lg border p-4 sm:p-5 text-white shadow-md space-y-3"
      style={{ backgroundColor: 'var(--ctgm-nav)', borderColor: '#C6A464' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <img
            src="/icon-192.png"
            alt={appName}
            className="w-11 h-11 rounded-lg border border-white/20 shrink-0"
          />
          <div className="space-y-0.5">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-[#C6A464]">
              {appName}
            </div>
            <h2 className="text-sm sm:text-base font-semibold">
              Open &ldquo;{contentTitle}&rdquo; in the CTGM App
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Install the app for faster playback, offline access, and instant ministry notifications.
            </p>
          </div>
        </div>
        {allowFallback && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Close app banner"
            className="p-1 rounded hover:bg-white/10 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 pt-1 text-xs">
        {isIos ? (
          iosUrl ? (
            <a
              href={iosUrl}
              target="_blank"
              rel="noreferrer"
              onClick={rememberAndContinue}
              className="px-4 py-2 rounded font-semibold inline-flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--ctgm-accent)', color: '#ffffff' }}
            >
              <Download className="w-3.5 h-3.5" /> DOWNLOAD CTGM APP (iOS)
            </a>
          ) : (
            <div className="px-3 py-2 rounded bg-white/10 border border-white/20 text-[11px] inline-flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#C6A464]" />
              <span>
                On iPhone/iPad Safari: tap <strong>Share</strong> → <strong>Add to Home Screen</strong>.
              </span>
            </div>
          )
        ) : (
          <>
            {isAndroid && (
              <a
                href={androidIntentUrl}
                className="px-4 py-2 rounded border border-[#C6A464] text-[#F4DDA8] font-semibold inline-flex items-center gap-1.5 hover:bg-white/10"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open in App
              </a>
            )}
            <a
              href={androidUrl}
              target="_blank"
              rel="noreferrer"
              onClick={rememberAndContinue}
              className="px-4 py-2 rounded font-semibold inline-flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--ctgm-accent)', color: '#ffffff' }}
            >
              <Download className="w-3.5 h-3.5" /> DOWNLOAD CTGM APP
            </a>
          </>
        )}

        {allowFallback && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="px-4 py-2 rounded border border-white/25 text-slate-200 hover:bg-white/10 font-semibold cursor-pointer"
          >
            Continue on Website
          </button>
        )}
      </div>
    </div>
  );
}
