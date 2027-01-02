'use client';

import Link from 'next/link';
import {
  Instagram,
  Twitter,
  Mail,
  Facebook,
  MessageCircle,
  Music2,
  Send,
  Loader2,
  CreditCard,
  Smartphone,
  Handshake,
  MapPin,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { useSettings } from './SettingsProvider';
import { useAppMode } from '@/hooks/useAppMode';
import CookieSettingsButton from '@/components/consent/CookieSettingsButton';

type SocialLinks = {
  instagram: string;
  twitter: string;
  facebook: string;
  tiktok: string;
  whatsapp: string;
  email: string;
};

export default function Footer() {
  const { theme, systemTheme } = useTheme();
  const { settings } = useSettings();
  const { isAppMode } = useAppMode();
  const [mounted, setMounted] = useState(false);
  const [links, setLinks] = useState<SocialLinks>({
    instagram: '',
    twitter: '',
    facebook: '',
    tiktok: '',
    whatsapp: '',
    email: settings?.store_email || 'spectrumcosmo01@gmail.com',
  });
  const [emailSub, setEmailSub] = useState('');
  const [subStatus, setSubStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/social-links')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setLinks((prev) => ({ ...prev, ...data }));
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (settings?.store_email) {
      setLinks((prev) => ({ ...prev, email: settings.store_email }));
    }
  }, [settings?.store_email]);

  if (isAppMode) return null;

  const currentTheme = mounted ? (theme === 'system' ? systemTheme : theme) : 'light';
  const isDark = currentTheme === 'dark';

  const logoSvgSrc = isDark
    ? 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426887/spectrumcosmo_mark_white_lnavri.svg'
    : 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426888/spectrumcosmo_mark_black_fahcqs.svg';

  const logoPngSrc = isDark
    ? 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426888/spectrumcosmo_mark_white_1024px_mppdiq.png'
    : 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1787426890/spectrumcosmo_mark_black_1024px_cwui04.png';

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = emailSub.trim();
    if (!trimmed) {
      setSubStatus({ type: 'error', msg: 'Please enter an email address' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setSubStatus({ type: 'error', msg: 'Invalid email format' });
      return;
    }

    setSubmitting(true);
    setSubStatus(null);

    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      });

      if (res.ok) {
        setSubStatus({ type: 'success', msg: 'Subscribed! Check your inbox.' });
        setEmailSub('');
      } else {
        const err = await res.json().catch(() => null);
        setSubStatus({
          type: 'error',
          msg:
            err?.error ||
            (res.status === 409 ? 'This email is already subscribed!' : 'Subscription failed'),
        });
      }
    } catch {
      setSubStatus({ type: 'error', msg: 'Something went wrong. Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const quickLinks = [
    { href: '/', label: 'Home' },
    { href: '/products', label: 'Products' },
    { href: '/custom-orders', label: 'Custom Orders' },
    { href: '/account/tracking', label: 'Track Order' },
    { href: '/reviews', label: 'Reviews' },
    { href: '/account', label: 'Account' },
    { href: '/contact', label: 'Contact' },
    { href: '/faq', label: 'FAQ' },
  ];

  const socialLinks = [
    { key: 'instagram', icon: Instagram, color: 'hover:bg-gradient-to-br from-pink-500 to-orange-500' },
    { key: 'twitter', icon: Twitter, color: 'hover:bg-blue-400' },
    { key: 'facebook', icon: Facebook, color: 'hover:bg-blue-600' },
    { key: 'tiktok', icon: Music2, color: 'hover:bg-black' },
    { key: 'whatsapp', icon: MessageCircle, color: 'hover:bg-green-500' },
  ];

  const paymentIcons = [
    { icon: CreditCard, name: 'PayChangu / Card' },
    { icon: Smartphone, name: 'OneKhusa / Mobile' },
    { icon: Handshake, name: 'Cash / Proof' },
  ];

  const companyName = settings?.store_name || 'SpectrumCosmo';
  const companyAddress = settings?.store_address || 'Blantyre & Lilongwe, Malawi';
  const companyEmail = settings?.store_email || 'spectrumcosmo01@gmail.com';
  const companyPhone = settings?.store_phone || '+265 893 16 02 02';
  const telHref = `tel:${companyPhone.replace(/[^\d+]/g, '')}`;
  const footerCopyright = settings?.footer_copyright || 'All rights reserved.';

  return (
    <footer className="bg-[var(--background-secondary)] text-[var(--foreground)] mt-20 border-t border-[var(--border)] font-sans">
      <div className="border-b border-[var(--border)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-10 md:py-12">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4 sm:gap-6">
            <div className="text-center md:text-left">
              <div className="inline-flex items-center gap-1.5 sm:gap-2 bg-[var(--primary)]/20 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full mb-2 sm:mb-3">
                <span className="text-[10px] sm:text-xs font-medium text-[var(--primary)]">
                  Get 10% off your first purchase
                </span>
              </div>
              <h3 className="text-base sm:text-xl font-bold text-[var(--foreground)]">
                Subscribe for exclusive drops
              </h3>
              <p className="text-xs sm:text-sm text-[var(--foreground-muted)] mt-0.5 sm:mt-1">
                Anime merch drops in Blantyre &amp; Lilongwe + 10% off
              </p>
            </div>

            <form onSubmit={handleSubscribe} className="w-full max-w-md md:w-80 lg:w-96">
              <div className="flex">
                <input
                  type="email"
                  value={emailSub}
                  onChange={(e) => setEmailSub(e.target.value)}
                  placeholder="Your email address"
                  className="flex-1 min-w-0 px-3 sm:px-4 py-2.5 sm:py-3 rounded-l-xl bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[var(--primary)] placeholder-[var(--foreground-muted)] min-h-[44px]"
                  required
                  disabled={submitting}
                />
                <button
                  type="submit"
                  disabled={submitting}
                  aria-label="Subscribe to newsletter"
                  className="bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 sm:px-5 rounded-r-xl transition disabled:opacity-50 text-white min-h-[44px] flex items-center justify-center shrink-0"
                >
                  {submitting ? (
                    <Loader2 size={16} className="sm:w-[18px] sm:h-[18px] animate-spin" />
                  ) : (
                    <Send size={16} className="sm:w-[18px] sm:h-[18px]" />
                  )}
                </button>
              </div>
              {subStatus && (
                <p
                  className={`text-[10px] sm:text-xs mt-1.5 text-center md:text-left ${
                    subStatus.type === 'success' ? 'text-emerald-500' : 'text-red-500'
                  }`}
                >
                  {subStatus.msg}
                </p>
              )}
            </form>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-10 md:py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-6 sm:gap-8 text-center sm:text-left">
          <div className="lg:col-span-4 space-y-3 sm:space-y-4">
            <img
              src={logoSvgSrc}
              alt={companyName}
              width={140}
              height={48}
              className="object-contain mx-auto sm:mx-0"
              onError={(e) => {
                e.currentTarget.src = logoPngSrc;
              }}
              style={{
                display: 'block',
                width: 'auto',
                height: '48px',
                maxHeight: '48px',
                objectFit: 'contain',
              }}
            />
            <p className="text-xs sm:text-sm text-[var(--foreground-muted)] leading-relaxed max-w-sm mx-auto sm:mx-0">
              Wear your excitement with pride. Premium custom apparel and anime merchandise for
              Blantyre, Lilongwe, and beyond.
            </p>
            <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 sm:gap-2 pt-1 sm:pt-2">
              {socialLinks.map((social) => {
                const url = links[social.key as keyof SocialLinks];
                if (!url) return null;
                const Icon = social.icon;
                return (
                  <a
                    key={social.key}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-9 h-9 bg-[var(--background)] rounded-full flex items-center justify-center transition-all hover:scale-110 text-[var(--foreground-muted)] hover:text-white ${social.color}`}
                    aria-label={social.key}
                  >
                    <Icon size={15} />
                  </a>
                );
              })}
              <a
                href={`mailto:${companyEmail}`}
                className="w-9 h-9 bg-[var(--background)] rounded-full flex items-center justify-center transition-all hover:scale-110 text-[var(--foreground-muted)] hover:text-white hover:bg-[var(--primary)]"
                aria-label="Email"
              >
                <Mail size={15} />
              </a>
            </div>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-bold text-xs sm:text-sm uppercase text-[var(--foreground)] mb-3 sm:mb-4 tracking-wider">
              Shop
            </h3>
            <ul className="space-y-1.5 sm:space-y-2">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-xs sm:text-sm text-[var(--foreground-muted)] hover:text-[var(--primary)] transition"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-bold text-xs sm:text-sm uppercase text-[var(--foreground)] mb-3 sm:mb-4 tracking-wider">
              Support
            </h3>
            <ul className="space-y-1.5 sm:space-y-2">
              <li>
                <Link
                  href="/size-guide"
                  className="text-xs sm:text-sm text-[var(--foreground-muted)] hover:text-[var(--primary)] transition"
                >
                  Size Guide
                </Link>
              </li>
              <li>
                <Link
                  href="/returns-and-exchanges"
                  className="text-xs sm:text-sm text-[var(--foreground-muted)] hover:text-[var(--primary)] transition"
                >
                  Returns &amp; Exchanges
                </Link>
              </li>
              <li>
                <Link
                  href="/shipping-information"
                  className="text-xs sm:text-sm text-[var(--foreground-muted)] hover:text-[var(--primary)] transition"
                >
                  Shipping Information
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="text-xs sm:text-sm text-[var(--foreground-muted)] hover:text-[var(--primary)] transition"
                >
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-xs sm:text-sm text-[var(--foreground-muted)] hover:text-[var(--primary)] transition"
                >
                  Privacy Policy
                </Link>
              </li>
              <li className="flex justify-center sm:justify-start font-sans">
                <CookieSettingsButton />
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-bold text-xs sm:text-sm uppercase text-[var(--foreground)] mb-3 sm:mb-4 tracking-wider">
              Contact Us
            </h3>
            <ul className="space-y-1.5 sm:space-y-2 mb-3 sm:mb-4">
              <li className="flex items-start justify-center sm:justify-start gap-2 text-xs sm:text-sm text-[var(--foreground-muted)]">
                <Mail size={14} className="text-neutral-950 dark:text-white flex-shrink-0 mt-0.5" />
                <a href={`mailto:${companyEmail}`} className="hover:text-[var(--primary)] transition">
                  {companyEmail}
                </a>
              </li>
              <li className="flex items-start justify-center sm:justify-start gap-2 text-xs sm:text-sm text-[var(--foreground-muted)]">
                <Smartphone
                  size={14}
                  className="text-neutral-950 dark:text-white flex-shrink-0 mt-0.5"
                />
                <a href={telHref} className="hover:text-[var(--primary)] transition">
                  {companyPhone}
                </a>
              </li>
              <li className="flex items-start justify-center sm:justify-start gap-2 text-xs sm:text-sm text-[var(--foreground-muted)]">
                <MapPin
                  size={14}
                  className="text-neutral-950 dark:text-white flex-shrink-0 mt-0.5"
                />
                <span>{companyAddress}</span>
              </li>
            </ul>
            <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 sm:gap-2 pt-1 sm:pt-2">
              {paymentIcons.map((payment) => {
                const Icon = payment.icon;
                return (
                  <div
                    key={payment.name}
                    className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 bg-[var(--background)] rounded-lg border border-[var(--border)]"
                  >
                    <Icon size={14} className="text-neutral-950 dark:text-white shrink-0" />
                    <span className="text-[10px] sm:text-xs text-[var(--foreground-muted)]">
                      {payment.name}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--border)] mt-6 sm:mt-8 pt-4 sm:pt-6 grid grid-cols-1 md:grid-cols-3 items-center gap-2 sm:gap-3 text-center">
          <p className="text-[10px] sm:text-xs text-[var(--foreground-muted)] md:text-left">
            © {new Date().getFullYear()} {companyName}. {footerCopyright}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 text-[10px] sm:text-xs">
            <Link
              href="/terms"
              className="text-[var(--foreground-muted)] hover:text-[var(--primary)] transition"
            >
              Terms
            </Link>
            <Link
              href="/privacy"
              className="text-[var(--foreground-muted)] hover:text-[var(--primary)] transition"
            >
              Privacy
            </Link>
            <Link
              href="/shipping-information"
              className="text-[var(--foreground-muted)] hover:text-[var(--primary)] transition"
            >
              Shipping
            </Link>
            <CookieSettingsButton />
          </div>
          <p className="text-[10px] sm:text-xs text-[var(--foreground-muted)] italic md:text-right">
            &ldquo;Wear your excitement with pride&rdquo;
          </p>
        </div>
      </div>
    </footer>
  );
}
