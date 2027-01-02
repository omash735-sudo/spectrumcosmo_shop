import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { Instrument_Sans } from 'next/font/google';
import { Toaster } from 'react-hot-toast';
import './globals.css';

import { ThemeProvider } from './providers';
import { SettingsProvider } from '@/components/storefront/SettingsProvider';
import { CurrencyProvider } from '@/components/storefront/CurrencyProvider';
import { CartProvider } from '@/components/storefront/CartProvider';
import { UserProvider } from '@/components/storefront/UserProvider';
import { WishlistProvider } from '@/components/storefront/WishlistProvider';
import { ConsentProvider } from '@/components/consent/ConsentProvider';
import ConsentBanner from '@/components/consent/ConsentBanner';
import ErrorBoundary from '@/components/ErrorBoundary';
import { NotificationProvider } from '@/components/ui/CustomNotification';
import TrackVisits from '@/components/TrackVisits';
import AppModeWrapper from '@/components/storefront/AppModeWrapper';
import PWAInstallPrompt from '@/components/storefront/PWAInstallPrompt';
import NativeStatusBar from '@/components/storefront/NativeStatusBar';
import LayoutWrapper from '@/components/LayoutWrapper';

const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-instrument-sans',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F97316',
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://spectrumcosmo.shop'),
  title: {
    default: 'SpectrumCosmo — Anime Apparel & Merch in Malawi',
    template: '%s | SpectrumCosmo',
  },
  description:
    'Anime merchandise and custom apparel in Blantyre & Lilongwe, Malawi. Hoodies, tees, jerseys, and accessories with fast local delivery.',
  keywords:
    'anime merchandise Malawi, Blantyre anime store, Lilongwe anime hoodies, custom apparel, anime jerseys',
  authors: [{ name: 'SpectrumCosmo' }],
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  openGraph: {
    title: 'SpectrumCosmo — Anime Apparel & Merch in Malawi',
    description:
      'Anime merchandise and custom apparel for Blantyre & Lilongwe. Express checkout and guest order tracking.',
    siteName: 'SpectrumCosmo',
    type: 'website',
    locale: 'en_US',
    images: [
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1777984813/1002913280-removebg-preview_cwcz7u.png',
        width: 1200,
        height: 630,
        alt: 'SpectrumCosmo Logo',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SpectrumCosmo — Anime Apparel & Merch in Malawi',
    description:
      'Anime merchandise and custom apparel for Blantyre & Lilongwe. Express checkout and guest order tracking.',
    images: [
      'https://res.cloudinary.com/dfsvnaslv/image/upload/v1777984813/1002913280-removebg-preview_cwcz7u.png',
    ],
  },
  icons: {
    icon: [
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426894/app_icon_orange_accent_wi0uge.svg',
        type: 'image/svg+xml',
      },
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426892/app_icon_dark_vhmfte.svg',
        type: 'image/svg+xml',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426894/app_icon_light_ce1msw.svg',
        type: 'image/svg+xml',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426896/app_icon_orange_accent_1024_kmjqwc.png',
        sizes: '1024x1024',
        type: 'image/png',
      },
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426890/app_icon_dark_1024_m4n3kk.png',
        sizes: '1024x1024',
        type: 'image/png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426896/app_icon_light_1024_zcsd01.png',
        sizes: '1024x1024',
        type: 'image/png',
        media: '(prefers-color-scheme: light)',
      },
    ],
    apple: [
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426891/app_icon_dark_ios_180_ygceyt.png',
        sizes: '180x180',
        type: 'image/png',
      },
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426894/app_icon_orange_accent_wi0uge.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
    shortcut: [
      {
        url: 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426892/app_icon_dark_vhmfte.svg',
        type: 'image/svg+xml',
      },
    ],
  },
  manifest: '/site.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'SpectrumCosmo',
  },
  formatDetection: {
    telephone: false,
  },
  verification: {
    google: 'c5PNYSm7peQZuexMZc_B6N3YAxWbEBFctbtpq-L2QEg',
  },
  other: {
    'msapplication-TileColor': '#F97316',
    'msapplication-config': '/browserconfig.xml',
  },
};

const fontVariablesStyle = {
  '--font-instrument-sans': instrumentSans.style.fontFamily,
  '--font-inter': 'var(--font-instrument-sans)',
  '--font-anton': 'var(--font-instrument-sans)',
  '--font-kanit': 'var(--font-instrument-sans)',
  '--font-bangers': 'var(--font-instrument-sans)',
  '--font-black-han-sans': 'var(--font-instrument-sans)',
} as React.CSSProperties;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={instrumentSans.variable}
      suppressHydrationWarning
      style={fontVariablesStyle}
    >
      <head>
        <link
          rel="mask-icon"
          href="https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426894/app_icon_orange_accent_wi0uge.svg"
          color="#F97316"
        />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="SpectrumCosmo" />
        <meta name="mobile-web-app-capable" content="yes" />

        <link
          rel="icon"
          type="image/png"
          sizes="192x192"
          href="https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426890/app_icon_dark_android_192_rcaktd.png"
        />
        <link
          rel="icon"
          type="image/png"
          sizes="512x512"
          href="https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426890/app_icon_dark_1024_m4n3kk.png"
        />
      </head>
      <body className="antialiased font-sans tabular-nums">
        <ThemeProvider>
          <ErrorBoundary>
            <ConsentProvider>
              <UserProvider>
                <SettingsProvider>
                  <CurrencyProvider>
                    <CartProvider>
                      <WishlistProvider>
                        <NotificationProvider>
                          <TrackVisits />
                          <NativeStatusBar />
                          <AppModeWrapper>
                            <Suspense fallback={<div className="min-h-screen bg-[var(--background)]" />}>
                              <LayoutWrapper>{children}</LayoutWrapper>
                            </Suspense>
                          </AppModeWrapper>
                          <PWAInstallPrompt />
                          <ConsentBanner />
                          <Toaster
                            position="top-right"
                            toastOptions={{
                              duration: 3500,
                              style: {
                                background: '#363636',
                                color: '#fff',
                                borderRadius: '12px',
                              },
                              success: {
                                duration: 2500,
                                iconTheme: { primary: '#22C55E', secondary: '#fff' },
                              },
                              error: {
                                duration: 4000,
                                iconTheme: { primary: '#EF4444', secondary: '#fff' },
                              },
                              loading: {
                                duration: 3000,
                                iconTheme: { primary: '#F97316', secondary: '#fff' },
                              },
                            }}
                          />
                        </NotificationProvider>
                      </WishlistProvider>
                    </CartProvider>
                  </CurrencyProvider>
                </SettingsProvider>
              </UserProvider>
            </ConsentProvider>
          </ErrorBoundary>
        </ThemeProvider>
      </body>
    </html>
  );
}
