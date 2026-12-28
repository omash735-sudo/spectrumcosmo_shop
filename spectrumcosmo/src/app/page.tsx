'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Search, ShieldCheck, Smartphone, Truck } from 'lucide-react';
import Navbar from '@/components/storefront/Navbar';
import Footer from '@/components/storefront/Footer';
import ProductCard from '@/components/storefront/ProductCard';

interface HomeProduct {
  id: string;
  name: string;
  price: number;
  compare_price?: number | null;
  image_url?: string | null;
  stock_quantity?: number;
  is_featured?: boolean;
}

interface CategoryItem {
  id: string;
  name: string;
}

export default function HomePage() {
  const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState('');
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [featured, setFeatured] = useState<HomeProduct[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const loadHomeData = async () => {
      try {
        const [productsRes, categoriesRes] = await Promise.all([
          fetch(`${API_BASE}/api/products?featured=true&limit=8`, { cache: 'no-store' }),
          fetch(`${API_BASE}/api/categories`, { cache: 'no-store' }),
        ]);

        if (productsRes.ok) {
          const pData = await productsRes.json();
          const list: HomeProduct[] = pData.products || pData || [];
          if (!cancelled) setFeatured(list.slice(0, 8));
        }

        if (categoriesRes.ok) {
          const cData = await categoriesRes.json();
          const cats: CategoryItem[] = cData.categories || cData || [];
          if (!cancelled) setCategories(cats);
        }
      } catch (err) {
        console.error('Failed to load homepage data:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadHomeData();
    return () => {
      cancelled = true;
    };
  }, [API_BASE]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    router.push(trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products');
  };

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[var(--background)]">
        {/* Hero: value prop, search, primary CTA, payment rail summary */}
        <section className="border-b border-[var(--border)] bg-[var(--background-card)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
                SpectrumCosmo · Blantyre & Nationwide
              </p>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[var(--foreground)]">
                Shop verified essentials with checkout built for Malawi.
              </h1>
              <p className="text-sm sm:text-base text-[var(--foreground-muted)] max-w-xl">
                Pay instantly with PayChangu or OneKhusa, or submit manual proof of payment and
                track verification through delivery.
              </p>

              <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-lg">
                <div className="relative flex-1">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search skincare, accessories, bundles..."
                    className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-[var(--border)] bg-[var(--background)] text-sm text-[var(--foreground)]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-semibold transition"
                >
                  Search
                </button>
              </form>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link
                  href="/products"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-neutral-900 dark:bg-white dark:text-neutral-900 px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90"
                >
                  Shop All Products <ArrowRight size={16} />
                </Link>
                <Link
                  href="/account/orders"
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] px-5 py-3 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition"
                >
                  Track Orders
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-1 gap-3">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] p-4 flex items-start gap-3">
                <Smartphone className="text-[var(--primary)] shrink-0 mt-0.5" size={18} />
                <div>
                  <p className="text-sm font-semibold">Instant & Manual Rails</p>
                  <p className="text-xs text-[var(--foreground-muted)]">
                    PayChangu redirects, OneKhusa TAN prompts, or bank/mobile receipts.
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] p-4 flex items-start gap-3">
                <Truck className="text-[var(--primary)] shrink-0 mt-0.5" size={18} />
                <div>
                  <p className="text-sm font-semibold">Delivery & Quotes</p>
                  <p className="text-xs text-[var(--foreground-muted)]">
                    Standard courier rates or custom delivery quotes right in checkout.
                  </p>
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] p-4 flex items-start gap-3">
                <ShieldCheck className="text-[var(--primary)] shrink-0 mt-0.5" size={18} />
                <div>
                  <p className="text-sm font-semibold">Variant-Accurate Cart</p>
                  <p className="text-xs text-[var(--foreground-muted)]">
                    Sizes, colors, pricing, and stock stay synced across tabs.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Horizontal category strip */}
        {categories.length > 0 && (
          <section className="border-b border-[var(--border)] bg-[var(--background)]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center gap-2 overflow-x-auto">
              <Link
                href="/products"
                className="shrink-0 rounded-full bg-[var(--primary)] px-4 py-1.5 text-xs sm:text-sm font-medium text-white"
              >
                All Categories
              </Link>
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/products?category=${encodeURIComponent(cat.id)}`}
                  className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--background-card)] px-4 py-1.5 text-xs sm:text-sm font-medium text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition"
                >
                  {cat.name}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Featured products shelf */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-[var(--foreground)]">Best Sellers</h2>
              <p className="text-sm text-[var(--foreground-muted)]">
                Pick a product to view variants or add directly to your cart.
              </p>
            </div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--primary)] hover:underline"
            >
              Browse catalog <ArrowRight size={15} />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-72 rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] animate-pulse"
                />
              ))}
            </div>
          ) : featured.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-8 text-center space-y-3">
              <p className="text-sm text-[var(--foreground-muted)]">
                Featured items are loading. View the full catalog to place an order.
              </p>
              <Link
                href="/products"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white"
              >
                Open Catalog <ArrowRight size={15} />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
              {featured.map((product) => (
                <ProductCard key={product.id} product={product as any} />
              ))}
            </div>
          )}
        </section>

        {/* Bottom trust strip */}
        <section className="border-t border-[var(--border)] bg-[var(--background-card)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <span>No browser popups — inline confirmations everywhere</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <span>Multi-currency display with checkout totals in MWK</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <span>Direct handoff to /checkout/payment for both rails</span>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
