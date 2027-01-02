'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { apiFetch } from '@/lib/api';
import { FolderOpen, ArrowRight, Search, X } from 'lucide-react';

interface Category {
  id: string | number;
  name: string;
  slug?: string;
  image_url?: string | null;
  is_active?: boolean;
  sort_order?: number;
  product_count?: number;
}

const CATEGORY_ALIASES: Record<string, string[]> = {
  hoodies: ['hoodie', 'pullover', 'sweatshirt'],
  tees: ['t-shirt', 'tshirts', 'shirts', 'apparel'],
  figures: ['statue', 'collectibles', 'nendoroid'],
};

export default function CategoriesSection({
  initialCategories = [],
  showFilter = false,
}: {
  initialCategories?: Category[];
  showFilter?: boolean;
}) {
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [loading, setLoading] = useState(initialCategories.length === 0);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let cancelled = false;

    apiFetch('/api/public/categories')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.categories)
          ? data.categories
          : [];
        setCategories(list);
      })
      .catch((err) => {
        if (!cancelled) console.error('Failed to load categories:', err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const visibleCategories = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    return categories
      .filter((c) => c && c.is_active !== false)
      .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
      .filter((c) => {
        if (!normalized) return true;
        const haystack = `${c.name} ${c.slug ?? ''}`.toLowerCase();
        if (haystack.includes(normalized)) return true;

        return Object.entries(CATEGORY_ALIASES).some(
          ([key, aliases]) =>
            (haystack.includes(key) || aliases.some((a) => haystack.includes(a))) &&
            (key.includes(normalized) || aliases.some((a) => a.includes(normalized)))
        );
      });
  }, [categories, query]);

  if (loading) {
    return (
      <section aria-label="Shop by Category" className="font-sans">
        <div className="h-7 w-48 rounded-lg bg-[var(--background-secondary)] animate-pulse mb-6" />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 md:gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-2.5">
              <div className="aspect-square rounded-2xl bg-[var(--background-secondary)] animate-pulse" />
              <div className="h-4 w-2/3 mx-auto rounded bg-[var(--background-secondary)] animate-pulse" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (categories.length === 0) return null;

  return (
    <section aria-label="Shop by Category" className="font-sans">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6 md:mb-8">
        <div className="min-w-0">
          <span className="inline-block text-[var(--primary)] text-[11px] md:text-xs font-semibold uppercase tracking-[0.18em] mb-1.5">
            Browse
          </span>
          <h2 className="text-2xl md:text-3xl lg:text-4xl font-bold text-[var(--foreground)] leading-tight tracking-tight">
            Shop by Category
          </h2>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          {showFilter && (
            <div className="relative flex-1 sm:w-56">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter categories..."
                aria-label="Filter categories"
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--background-card)] pl-9 pr-8 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--foreground-muted)] focus:outline-none focus:border-[var(--primary)]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear category filter"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          <Link
            href="/products"
            className="group inline-flex items-center gap-1.5 shrink-0 text-sm font-semibold text-[var(--foreground-muted)] hover:text-[var(--primary)] transition-colors"
          >
            View All
            <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>
      </div>

      {visibleCategories.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-8 text-center">
          <p className="text-sm text-[var(--foreground-muted)]">
            No categories match &ldquo;{query}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="mt-3 text-sm font-semibold text-[var(--primary)] hover:underline"
          >
            Reset filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4 md:gap-5">
          {visibleCategories.map((category, idx) => {
            const categoryParam = category.slug || category.name || String(category.id);
            const itemCount =
              typeof category.product_count === 'number' ? category.product_count : 0;

            return (
              <Link
                key={String(category.id)}
                href={`/products?category=${encodeURIComponent(categoryParam)}`}
                className="group flex flex-col items-center text-center"
              >
                <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-[var(--background-secondary)] border border-[var(--border)] transition-[border-color,box-shadow] duration-300 group-hover:border-[var(--primary)]/40 group-hover:shadow-lg">
                  {category.image_url ? (
                    <Image
                      src={category.image_url}
                      alt={category.name || 'Category'}
                      fill
                      loading={idx < 6 ? 'eager' : 'lazy'}
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 25vw, 16vw"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[var(--primary)]/10 to-[var(--primary)]/5">
                      <FolderOpen size={28} className="text-[var(--primary)]" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                </div>

                <div className="mt-3 w-full px-1">
                  <h3 className="font-semibold text-[var(--foreground)] text-sm sm:text-base group-hover:text-[var(--primary)] transition-colors line-clamp-1">
                    {category.name || 'Category'}
                  </h3>
                  {itemCount > 0 && (
                    <p className="text-xs text-[var(--foreground-muted)] mt-0.5 tabular-nums">
                      {itemCount} {itemCount === 1 ? 'item' : 'items'}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
