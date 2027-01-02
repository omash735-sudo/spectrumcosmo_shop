'use client';

import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import { useAppMode } from '@/hooks/useAppMode';
import { usePlatform } from '@/hooks/usePlatform';
import Navbar from '@/components/storefront/Navbar';
import Footer from '@/components/storefront/Footer';
import MobileHeader from '@/components/storefront/MobileHeader';
import MobileSearchBar from '@/components/storefront/MobileSearchBar';
import MobileBottomNav from '@/components/storefront/MobileBottomNav';
import ChatWidget from '@/components/chat/ChatWidget';

const NO_NAV_PATHS = [
  '/auth',
  '/login',
  '/signup',
  '/register',
  '/reset-password',
  '/forgot-password',
  '/welcome',
  '/verify-email',
];

const NO_MOBILE_HEADER_PATHS = [
  '/',
  '/products',
  '/account',
  '/account/profile',
  '/account/orders',
  '/account/wishlist',
  '/account/tracking',
];

const NO_MOBILE_SEARCH_PATHS = ['/products', '/account/tracking'];

const APP_BOTTOM_NAV_PATHS = [
  '/',
  '/products',
  '/cart',
  '/account',
  '/account/tracking',
  '/events',
  '/reviews',
];

const HIDE_CHAT_PREFIXES = [
  '/checkout',
  '/login',
  '/auth',
  '/register',
  '/admin',
  '/dashboard',
  '/account/payments',
  '/account/settings',
  '/account/profile',
];

const EXACT_MATCH_ONLY = ['/account'];

export default function LayoutWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { isAppMode } = useAppMode();
  const { isNative } = usePlatform();

  const normalizedPath = (pathname || '/').replace(/\/+$/, '') || '/';

  const matches = (path: string) => {
    if (path === '/') return normalizedPath === '/';
    if (EXACT_MATCH_ONLY.includes(path)) return normalizedPath === path;
    return normalizedPath === path || normalizedPath.startsWith(`${path}/`);
  };

  const isNoNavPage = NO_NAV_PATHS.some(matches);
  const showBottomNav = APP_BOTTOM_NAV_PATHS.some(matches);
  const suppressMobileHeader = NO_MOBILE_HEADER_PATHS.some(matches);
  const suppressMobileSearch = NO_MOBILE_SEARCH_PATHS.some(matches);
  const showChat = !HIDE_CHAT_PREFIXES.some((prefix) => matches(prefix));

  if (isNoNavPage) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--background)]">
        <main className="flex-1 flex items-center justify-center">{children}</main>
      </div>
    );
  }

  if (isAppMode || isNative) {
    return (
      <div className="flex flex-col min-h-screen bg-[var(--background)]">
        {!isNative && !suppressMobileHeader && <MobileHeader />}
        {!suppressMobileSearch && <MobileSearchBar />}
        <main className={clsx('flex-1', showBottomNav && 'pb-20')}>{children}</main>
        {showBottomNav && <MobileBottomNav />}
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-[var(--background)]">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      {showChat && <ChatWidget />}
    </div>
  );
}
