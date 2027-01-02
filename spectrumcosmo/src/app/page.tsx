'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Search,
  Smartphone,
  Sparkles,
  Truck,
} from 'lucide-react';
import ProductCard, { type ProductCardProduct } from '@/components/storefront/ProductCard';
import CategoriesStrip, { type CategoryStripItem } from '@/components/storefront/CategoriesStrip';

interface HomeProduct extends ProductCardProduct {
  id: string;
  name: string;
  price: number;
  is_featured?: boolean;
}

export default function HomePage() {
  const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState('');
  const [categories, setCategories] = useState<CategoryStripItem[]>([]);
  const [featured, setFeatured] = useState<HomeProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    const loadHomeData = async () => {
      try {
        const [productsRes, categoriesRes] = await Promise.all([
          fetch(`${API_BASE}/api/products?featured=true&limit=8`, { signal: controller.signal }),
          fetch(`${API_BASE}/api/categories`, { signal: controller.signal }),
        ]);

        if (productsRes.ok) {
          const pData = await productsRes.json();
          const list: HomeProduct[] = Array.isArray(pData?.products)
            ? pData.products
            : Array.isArray(pData)
            ? pData
            : [];
          if (!controller.signal.aborted) setFeatured(list.slice(0, 8));
        }

        if (categoriesRes.ok) {
          const cData = await categoriesRes.json();
          const cats: CategoryStripItem[] = Array.isArray(cData?.categories)
            ? cData.categories
            : Array.isArray(cData)
            ? cData
            : [];
          if (!controller.signal.aborted) {
            setCategories(cats.filter((c) => c && c.is_active !== false));
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          console.error('Failed to load homepage data:', err);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void loadHomeData();
    return () => controller.abort();
  }, [API_BASE]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    router.push(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products');
  };

  const customOrderHref = searchQuery.trim()
    ? `/custom-orders?q=${encodeURIComponent(searchQuery.trim())}`
    : '/custom-orders';

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Compact Hero */}
      <section className="border-b border-[var(--border)] bg-[var(--background-card)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10">
          <div className="max-w-2xl space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
              Spectrum Cosmo · Blantyre &amp; Lilongwe
            </p>
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[var(--foreground)]">
              Anime hoodies, tees &amp; collectibles delivered across Malawi.
            </h1>
            <p className="text-sm sm:text-base text-[var(--foreground-muted)]">
              Prices in MWK. Fast guest checkout with PayChangu, OneKhusa, or manual proof of payment.
            </p>

            <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-lg">
              <div className="relative flex-1 min-w-0">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search hoodies, figures, Naruto, Gojo..."
                  className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm text-[var(--foreground)]"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] shrink-0 px-4 sm:px-5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold transition"
              >
                Search
              </button>
            </form>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link
                href="/products"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
              >
                Shop All Gear <ArrowRight size={15} />
              </Link>
              <Link
                href="/account/tracking"
                className="inline-flex min-h-[42px] items-center rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition"
              >
                Track Order
              </Link>
              <a
                href="https://wa.me/265893160202"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition"
              >
                <MessageCircle size={15} className="text-neutral-950 dark:text-white" />
                WhatsApp
              </a>
            </div>
          </div>

          {/* Monotone theme-adaptive payment & delivery strip */}
          <div className="mt-5 pt-4 border-t border-[var(--border)] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[var(--foreground-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Smartphone size={14} className="text-neutral-950 dark:text-white shrink-0" />
              PayChangu &amp; OneKhusa
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Truck size={14} className="text-neutral-950 dark:text-white shrink-0" />
              Blantyre, Lilongwe &amp; Nationwide
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-neutral-950 dark:text-white shrink-0" />
              No account required to order
            </span>
          </div>
        </div>
      </section>

      {/* Shared visual category navigation */}
      <CategoriesStrip categories={categories} />

      {/* Featured products shelf */}
      <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--foreground)]">Best Sellers</h2>
            <p className="text-xs sm:text-sm text-[var(--foreground-muted)]">
              In stock and ready for dispatch.
            </p>
          </div>
          <Link
            href="/products"
            className="inline-flex items-center gap-1 shrink-0 text-xs sm:text-sm font-semibold text-[var(--primary)] hover:underline"
          >
            View all <ArrowRight size={14} />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-64 rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] animate-pulse"
              />
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-8 text-center space-y-3">
            <p className="text-sm text-[var(--foreground-muted)]">
              Browse the full catalog to see what&apos;s in stock.
            </p>
            <Link
              href="/products"
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white"
            >
              Open Catalog <ArrowRight size={15} />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Compact reverse-shopping discovery banner */}
      <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pb-8 sm:pb-10">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] px-4 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-semibold text-[var(--foreground)]">
                Can&apos;t find what you&apos;re looking for?
              </p>
              <p className="text-xs sm:text-sm text-[var(--foreground-muted)]">
                Send a reference, colorway, or anime piece for Blantyre &amp; Lilongwe sourcing.
              </p>
            </div>
          </div>

          <Link
            href={customOrderHref}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] px-4 py-2 text-sm font-semibold text-white transition"
          >
            Request a Custom Order <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* Buyer-friendly trust strip */}
      <section className="border-t border-[var(--border)] bg-[var(--background-card)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm text-[var(--foreground-muted)]">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={16} className="text-neutral-950 dark:text-white shrink-0" />
            <span>30-second Express Checkout in MWK</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={16} className="text-neutral-950 dark:text-white shrink-0" />
            <span>Track any order with your SPC code</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 size={16} className="text-neutral-950 dark:text-white shrink-0" />
            <span>Direct WhatsApp help: 089 316 0202</span>
          </div>
        </div>
      </section>
    </div>
  );
}
