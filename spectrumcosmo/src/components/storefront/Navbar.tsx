 'use client';

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import {
  Menu,
  X,
  ShoppingCart,
  User,
  HelpCircle,
  Star,
  Home,
  Info,
  Package,
  LogOut,
  ChevronDown,
  Tag,
  Truck,
  Shield,
  Gift,
  Zap,
  Clock,
  Heart,
  ArrowRight,
  CalendarDays,
} from 'lucide-react';
import clsx from 'clsx';
import { useTheme } from 'next-themes';

import CurrencySelector from '@/components/storefront/CurrencySelector';
import { useCart } from '@/components/storefront/CartProvider';
import CartDrawer from '@/components/storefront/CartDrawer';
import UserMenu from '@/components/storefront/UserMenu';
import NotificationBell from '@/components/ui/NotificationBell';
import { useUser } from '@/components/storefront/UserProvider';

const categories = [
  { name: 'T-Shirts', href: '/products?category=T-Shirts' },
  { name: 'Hoodies', href: '/products?category=Hoodies' },
  { name: 'Accessories', href: '/products?category=Accessories' },
  { name: 'Anime Jerseys', href: '/products?category=Anime Jerseys' },
];

const desktopLinks = [
  { href: '/', label: 'Home' },
  { href: '/products', label: 'Products', hasDropdown: true },
  { href: '/account/tracking', label: 'Track Order' },
  { href: '/events', label: 'Events' },
  { href: '/reviews', label: 'Reviews' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

interface BannerItem {
  icon: string;
  text: string;
}

interface BannerData {
  is_active: boolean;
  items: BannerItem[];
  background_color: string;
  text_color: string;
}

const iconMap: Record<string, any> = {
  Truck,
  Shield,
  Tag,
  Star,
  Heart,
  Gift,
  Zap,
  Clock,
  Package,
  ShoppingCart,
};

const getIconComponent = (iconName: string) => iconMap[iconName] || Tag;

export default function Navbar() {
  const { user } = useUser();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [bannerData, setBannerData] = useState<BannerData | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [mounted, setMounted] = useState(false);

  const dropdownTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { totalItems } = useCart();
  const { theme, systemTheme } = useTheme();
  const pathname = usePathname();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/banner')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setBannerData(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    let active = true;
    fetch('/api/notifications/unread-count')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active) setUnreadCount(data?.count || 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setOpenDropdown(null);
  }, [pathname]);

  const handleMouseEnter = (label: string) => {
    if (dropdownTimeout.current) clearTimeout(dropdownTimeout.current);
    setOpenDropdown(label);
  };

  const handleMouseLeave = () => {
    dropdownTimeout.current = setTimeout(() => setOpenDropdown(null), 180);
  };

  const currentTheme = mounted ? (theme === 'system' ? systemTheme : theme) : 'light';
  const isDark = currentTheme === 'dark';

  const logoSvgSrc = isDark
    ? 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426887/spectrumcosmo_mark_white_lnavri.svg'
    : 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426888/spectrumcosmo_mark_black_fahcqs.svg';

  const logoPngSrc = isDark
    ? 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426888/spectrumcosmo_mark_white_1024px_mppdiq.png'
    : 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426890/spectrumcosmo_mark_black_1024px_cwui04.png';

  const isLoggedIn = !!user;
  const displayName = user?.name || user?.email?.split('@')[0] || 'Guest';
  const profileImage = user?.profileImage;

  const showBanner =
    bannerData?.is_active !== false && Array.isArray(bannerData?.items) && bannerData.items.length > 0;
  const bgColor = bannerData?.background_color || 'var(--primary)';
  const textColor = bannerData?.text_color || '#FFFFFF';

  const openCart = () => {
    setCartOpen(true);
    setMobileMenuOpen(false);
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } catch (error) {
      console.error('Logout error:', error);
    }
    // Preserve guest cart and checkout draft keys
    sessionStorage.clear();
    window.location.replace('/');
  };

  return (
    <>
      <style>{`
        @keyframes banner-marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .banner-marquee {
          animation: banner-marquee 22s linear infinite;
        }
      `}</style>

      <header
        className={clsx(
          'sticky top-0 z-50 transition-shadow duration-200',
          scrolled
            ? 'bg-[var(--background-card)] shadow-md'
            : 'bg-[var(--background-card)] border-b border-[var(--border)]'
        )}
      >
        {showBanner && (
          <div
            className="py-1.5 text-xs md:text-sm overflow-hidden"
            style={{ backgroundColor: bgColor, color: textColor }}
          >
            <div className="hidden md:flex items-center justify-center gap-6 whitespace-nowrap">
              {bannerData!.items.map((item, idx) => {
                const Icon = getIconComponent(item.icon);
                return (
                  <span key={idx} className="flex items-center gap-1">
                    <Icon size={14} />
                    {item.text}
                  </span>
                );
              })}
            </div>
            <div className="flex md:hidden whitespace-nowrap banner-marquee">
              {[...bannerData!.items, ...bannerData!.items].map((item, idx) => {
                const Icon = getIconComponent(item.icon);
                return (
                  <span key={idx} className="flex items-center gap-1 mx-4">
                    <Icon size={12} />
                    {item.text}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* DESKTOP */}
        <div className="hidden lg:block max-w-7xl mx-auto px-6 py-3">
          <div className="flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5 h-11 flex-shrink-0">
              <img
                src={logoSvgSrc}
                alt="SpectrumCosmo"
                className="h-10 w-auto object-contain"
                onError={(e) => {
                  e.currentTarget.src = logoPngSrc;
                }}
              />
              <span className="text-xl font-bold text-[var(--foreground)]">
                Spectrum<span className="text-[var(--primary)]">Cosmo</span>
              </span>
            </Link>

            <nav className="flex items-center gap-1">
              {desktopLinks.map((link) => {
                const isActive =
                  pathname === link.href ||
                  (link.href !== '/' && pathname?.startsWith(link.href));

                return (
                  <div
                    key={link.href}
                    className="relative"
                    onMouseEnter={() => link.hasDropdown && handleMouseEnter(link.label)}
                    onMouseLeave={handleMouseLeave}
                  >
                    <Link
                      href={link.href}
                      className={clsx(
                        'px-4 py-2 text-sm font-medium rounded-full transition-colors flex items-center gap-1',
                        isActive
                          ? 'bg-[var(--primary)] text-white'
                          : 'text-[var(--foreground-muted)] hover:bg-[var(--background-secondary)] hover:text-[var(--primary)]'
                      )}
                    >
                      {link.label}
                      {link.hasDropdown && (
                        <ChevronDown
                          size={14}
                          className={clsx(
                            'transition-transform',
                            openDropdown === link.label && 'rotate-180'
                          )}
                        />
                      )}
                    </Link>

                    {link.hasDropdown && openDropdown === link.label && (
                      <div className="absolute top-full left-0 mt-2 w-64 bg-[var(--background-card)] rounded-xl shadow-lg border border-[var(--border)] py-2 z-50">
                        <div className="px-4 py-2 border-b border-[var(--border)]">
                          <p className="text-xs font-semibold text-[var(--foreground-muted)] uppercase">
                            Shop by Category
                          </p>
                        </div>
                        {categories.map((cat) => (
                          <Link
                            key={cat.name}
                            href={cat.href}
                            className="block px-4 py-2.5 text-sm text-[var(--foreground-muted)] hover:bg-[var(--primary)]/10 hover:text-[var(--primary)]"
                            onClick={() => setOpenDropdown(null)}
                          >
                            {cat.name}
                          </Link>
                        ))}
                        <div className="border-t border-[var(--border)] mt-2 pt-2">
                          <Link
                            href="/products"
                            className="flex items-center justify-between px-4 py-2.5 text-sm text-[var(--primary)] hover:bg-[var(--primary)]/10"
                            onClick={() => setOpenDropdown(null)}
                          >
                            View All Products
                            <ArrowRight size={14} />
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="flex items-center gap-2">
              <CurrencySelector />
              {isLoggedIn && unreadCount > 0 && <NotificationBell />}

              <button
                type="button"
                onClick={openCart}
                className="relative p-2 rounded-full hover:bg-[var(--background-secondary)] transition-colors flex items-center justify-center min-h-[44px] min-w-[44px]"
                aria-label="Cart"
                data-onboarding="cart"
              >
                <ShoppingCart size={20} className="text-[var(--foreground-muted)]" />
                {totalItems > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-[var(--primary)] text-white text-[10px] font-bold min-w-[18px] h-4 px-1 rounded-full flex items-center justify-center">
                    {totalItems > 99 ? '99+' : totalItems}
                  </span>
                )}
              </button>

              <UserMenu />
            </div>
          </div>
        </div>

        {/* TABLET */}
        <div className="hidden md:block lg:hidden max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" className="flex items-center gap-2 h-10 flex-shrink-0">
              <img
                src={logoSvgSrc}
                alt="SpectrumCosmo"
                className="h-9 w-auto object-contain"
                onError={(e) => {
                  e.currentTarget.src = logoPngSrc;
                }}
              />
              <span className="text-lg font-bold text-[var(--foreground)]">
                Spectrum<span className="text-[var(--primary)]">Cosmo</span>
              </span>
            </Link>

            <nav className="flex items-center gap-1">
              {desktopLinks.slice(0, 4).map((link) => {
                const isActive = pathname === link.href || pathname?.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={clsx(
                      'px-3 py-1.5 text-xs font-medium rounded-full whitespace-nowrap',
                      isActive
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--foreground-muted)] hover:bg-[var(--background-secondary)]'
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-1 flex-shrink-0">
              {isLoggedIn && unreadCount > 0 && <NotificationBell />}
              <button
                type="button"
                onClick={openCart}
                className="relative p-2 rounded-full hover:bg-[var(--background-secondary)] flex items-center justify-center min-h-[44px] min-w-[44px]"
                aria-label="Cart"
              >
                <ShoppingCart size={18} className="text-[var(--foreground-muted)]" />
                {totalItems > 0 && (
                  <span className="absolute top-0.5 right-0.5 bg-[var(--primary)] text-white text-[9px] font-bold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">
                    {totalItems > 99 ? '99+' : totalItems}
                  </span>
                )}
              </button>
              <UserMenu />
            </div>
          </div>
        </div>

        {/* MOBILE */}
        <div className="md:hidden flex items-center justify-between px-3 py-2 min-h-[56px] relative">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 rounded-full hover:bg-[var(--background-secondary)] min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Menu"
          >
            <Menu size={22} className="text-[var(--foreground-muted)]" />
          </button>

          <Link
            href="/"
            className="absolute left-1/2 -translate-x-1/2 flex items-center justify-center h-9"
          >
            <img
              src={logoSvgSrc}
              alt="SpectrumCosmo"
              className="h-8 w-auto object-contain"
              onError={(e) => {
                e.currentTarget.src = logoPngSrc;
              }}
            />
          </Link>

          <div className="flex items-center gap-1">
            {isLoggedIn && unreadCount > 0 && <NotificationBell />}
            <UserMenu />
            <button
              type="button"
              onClick={openCart}
              className="relative p-2 rounded-full hover:bg-[var(--background-secondary)] min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Cart"
            >
              <ShoppingCart size={19} className="text-[var(--foreground-muted)]" />
              {totalItems > 0 && (
                <span className="absolute top-0.5 right-0.5 bg-[var(--primary)] text-white text-[9px] font-bold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">
                  {totalItems > 99 ? '99+' : totalItems}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE DRAWER */}
      {mobileMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/50 md:hidden"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              className="absolute left-0 top-0 w-[85%] max-w-sm h-full bg-[var(--background-card)] shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center p-4 border-b border-[var(--border)]">
                <img
                  src={logoSvgSrc}
                  alt="SpectrumCosmo"
                  className="h-8 w-auto object-contain"
                  onError={(e) => {
                    e.currentTarget.src = logoPngSrc;
                  }}
                />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-full hover:bg-[var(--background-secondary)] min-h-[44px] min-w-[44px] flex items-center justify-center"
                  aria-label="Close menu"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="p-4 bg-[var(--background-secondary)] border-b border-[var(--border)] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {profileImage ? (
                    <Image
                      src={profileImage}
                      alt={displayName}
                      width={40}
                      height={40}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-10 h-10 bg-[var(--primary)]/10 rounded-full flex items-center justify-center">
                      <User size={18} className="text-[var(--primary)]" />
                    </div>
                  )}
                  <div>
                    <p className="font-semibold text-[var(--foreground)]">{displayName}</p>
                    <p className="text-xs text-[var(--foreground-muted)]">
                      {isLoggedIn ? 'Logged in' : 'Guest'}
                    </p>
                  </div>
                </div>
                <Link
                  href={isLoggedIn ? '/account/profile' : '/auth/login'}
                  onClick={() => setMobileMenuOpen(false)}
                  className="bg-[var(--primary)] text-white text-xs font-semibold px-4 py-2 rounded-full"
                >
                  {isLoggedIn ? 'Profile' : 'Sign In'}
                </Link>
              </div>

              <div className="px-4 py-3 border-b border-[var(--border)]">
                <CurrencySelector />
              </div>

              <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
                <Link href="/" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--background-secondary)] min-h-[44px]">
                  <Home size={18} /> Home
                </Link>
                <Link href="/products" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--background-secondary)] min-h-[44px]">
                  <Package size={18} /> Products
                </Link>
                <Link href="/account/tracking" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--background-secondary)] min-h-[44px]">
                  <Truck size={18} /> Track Order
                </Link>
                <Link href="/events" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--background-secondary)] min-h-[44px]">
                  <CalendarDays size={18} /> Events
                </Link>
                <Link href="/reviews" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--background-secondary)] min-h-[44px]">
                  <Star size={18} /> Reviews
                </Link>
                <Link href="/about" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--background-secondary)] min-h-[44px]">
                  <Info size={18} /> About
                </Link>
                <Link href="/contact" onClick={() => setMobileMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[var(--background-secondary)] min-h-[44px]">
                  <HelpCircle size={18} /> Contact
                </Link>
              </div>

              {isLoggedIn && (
                <div className="p-4 border-t border-[var(--border)]">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-2 px-3 py-2.5 w-full text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl min-h-[44px]"
                  >
                    <LogOut size={18} /> Log out
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </>
  );
}
