'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { DEFERRED_DEEP_LINK_KEY } from './SmartAppBanner';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'ctgm_pwa_prompt_dismissed_until';

export function PwaManager() {
  const router = useRouter();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    // Deferred deep-link recovery on first launch inside the installed standalone app
    if (standalone && window.location.pathname === '/') {
      try {
        const raw = localStorage.getItem(DEFERRED_DEEP_LINK_KEY);
        if (raw) {
          localStorage.removeItem(DEFERRED_DEEP_LINK_KEY);
          const parsed = JSON.parse(raw) as { path?: string; savedAt?: number };
          const isFresh = parsed.savedAt && Date.now() - parsed.savedAt < 7 * 24 * 60 * 60 * 1000;
          if (isFresh && parsed.path && parsed.path.startsWith('/') && parsed.path !== '/') {
            router.replace(parsed.path);
          }
        }
      } catch {
        // ignore storage parse errors
      }
    }

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua) && !standalone;
    setIsIos(iosDevice);

    const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) || 0);
    const canShow = !standalone && Date.now() > dismissedUntil;

    if (iosDevice && canShow) {
      setShowBanner(true);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (canShow) {
        setShowBanner(true);
      }
    };

    const handleManualOpen = () => {
      if (!standalone) setShowBanner(true);
    };

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    setIsOffline(!navigator.onLine);

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('ctgm:open-install', handleManualOpen);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('ctgm:open-install', handleManualOpen);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const dismiss = () => {
    setShowBanner(false);
    try {
      // Wait 3 days before prompting again automatically
      localStorage.setItem(DISMISS_KEY, String(Date.now() + 3 * 24 * 60 * 60 * 1000));
    } catch {
      // ignore storage errors
    }
  };

  const installNow = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setShowBanner(false);
      setDeferredPrompt(null);
    }
  };

  return (
    <>
      {isOffline && (
        <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 px-3.5 py-2 rounded border shadow-lg ctgm-surface text-xs font-medium flex items-center gap-2 no-print">
          <WifiOff className="w-4 h-4 text-[#8B6F3E]" />
          <span>Offline Mode — Showing saved ministry content</span>
        </div>
      )}

      {!isStandalone && showBanner && (deferredPrompt || isIos) && (
        <div className="fixed bottom-20 lg:bottom-4 right-4 left-4 sm:left-auto sm:max-w-sm z-50 ctgm-surface border shadow-xl rounded-lg p-4 space-y-2.5 no-print safe-bottom">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <img src="/icon-192.png" alt="CTGM App Icon" className="w-10 h-10 rounded-lg border shrink-0" />
              <div>
                <div className="text-xs font-semibold">Install CTGM Ministry App</div>
                <div className="text-[11px] ctgm-muted">
                  Access daily scriptures, sermons &amp; events directly from your phone home screen anytime.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Close install banner"
              className="p-1 rounded hover:opacity-70 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {deferredPrompt ? (
            <button
              type="button"
              onClick={installNow}
              className="w-full py-2 rounded ctgm-btn-primary text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Install App on Phone
            </button>
          ) : (
            <div className="ctgm-surface-alt border rounded p-2.5 text-[11px] flex items-center gap-2">
              <Smartphone className="w-4 h-4 shrink-0" style={{ color: 'var(--ctgm-secondary)' }} />
              <span>
                On iPhone/iPad Safari: tap the <strong>Share</strong> icon and choose{' '}
                <strong>Add to Home Screen</strong>.
              </span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
