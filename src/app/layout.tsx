import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PortalProvider } from '@/components/PortalContext';
import { PwaManager } from '@/components/PwaManager';
import { MobileBottomNav } from '@/components/MobileBottomNav';

export const metadata: Metadata = {
  title: 'Christ Testament Global Mission | Official Ministry & Stewardship Portal',
  description:
    'Official website and ministry stewardship system for Christ Testament Global Mission — Daily Scriptures, Events, Missions, Sermons, and Leadership Administration.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'CTGM Portal',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#161E2E',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <PortalProvider>
          <div className="pb-20 lg:pb-0">{children}</div>
          <MobileBottomNav />
          <PwaManager />
        </PortalProvider>
      </body>
    </html>
  );
}
