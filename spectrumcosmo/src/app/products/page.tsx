 'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import ProductCard from '@/components/storefront/ProductCard';

interface CatalogProduct {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  compare_price?: number | null;
  currency?: string;
  image_url?: string | null;
  category_id?: string | null;
  category_name?: string | null;
  stock_quantity?: number;
  is_featured?: boolean;
}

interface CategoryOption {
  id: string;
  name: string;
}

const SEARCH_URL_DEBOUNCE_MS = 275;

function ProductsCatalogContent() {
  const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialCategory = searchParams.get('category') || 'all';
  const initialQuery = searchParams.get('q') || '';
  const initialSort = searchParams.get('sort') || 'featured';

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [searchTerm, setSearchTerm] = useState(initialQuery);
  const [sortBy, setSortBy] = useState(initialSort);

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSelectedCategory(searchParams.get('category') || 'all');
    setSearchTerm(searchParams.get('q') || '');
    setSortBy(searchParams.get('sort') || 'featured');
  }, [searchParams]);

  const clearPendingSearchSync = useCallback(() => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
  }, []);

  useEffect(() => clearPendingSearchSync, [clearPendingSearchSync]);

  const syncUrl = useCallback(
    (nextCategory: string, nextQuery: string, nextSort: string) => {
      clearPendingSearchSync();
      const params = new URLSearchParams();
      if (nextCategory && nextCategory !== 'all') params.set('category', nextCategory);
      if (nextQuery.trim()) params.set('q', nextQuery.trim());
      if (nextSort && nextSort !== 'featured') params.set('sort', nextSort);

      const queryString = params.toString();
      router.replace(queryString ? `/products?${queryString}` : '/products', {
        scroll: false,
      });
    },
    [clearPendingSearchSync, router]
  );

  const scheduleSearchUrlSync = useCallback(
    (nextCategory: string, nextQuery: string, nextSort: string) => {
      clearPendingSearchSync();
      searchDebounceRef.current = setTimeout(() => {
        syncUrl(nextCategory, nextQuery, nextSort);
      }, SEARCH_URL_DEBOUNCE_MS);
    },
    [clearPendingSearchSync, syncUrl]
  );

  useEffect(() => {
    let cancelled = false;
    const loadCatalog = async () => {
      setLoading(true);
      try {
        const [productsRes, categoriesRes] = await Promise.all([
          fetch(`${API_BASE}/api/products`, { cache: 'no-store' }),
          fetch(`${API_BASE}/api/categories`, { cache: 'no-store' }),
        ]);

        if (productsRes.ok) {
          const pData = await productsRes.json();
          if (!cancelled) setProducts(pData.products || pData || []);
        }
        if (categoriesRes.ok) {
          const cData = await categoriesRes.json();
          if (!cancelled) setCategories(cData.categories || cData || []);
        }
      } catch (err) {
        console.error('Failed to load catalog:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadCatalog();
    return () => {
      cancelled = true;
    };
  }, [API_BASE]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = products.filter((item) => {
      const matchesCategory =
        selectedCategory === 'all' ||
        String(item.category_id || '') === selectedCategory ||
        String(item.category_name || '').toLowerCase() === selectedCategory.toLowerCase();

      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description || '').toLowerCase().includes(q);

      return matchesCategory && matchesSearch;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    }
    return [...list].sort(
      (a, b) => Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured))
    );
  }, [products, selectedCategory, searchTerm, sortBy]);

  const handleClearFilters = () => {
    clearPendingSearchSync();
    setSelectedCategory('all');
    setSearchTerm('');
    setSortBy('featured');
    router.replace('/products', { scroll: false });
  };

  const hasActiveFilters =
    selectedCategory !== 'all' || Boolean(searchTerm.trim()) || sortBy !== 'featured';

  return (
    <div className="min-h-screen bg-[var(--background)] py-6 sm:py-10 px-3 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
              Storefront Catalog
            </h1>
            <p className="text-sm text-[var(--foreground-muted)] mt-1">
              Blantyre &amp; Lilongwe anime drops — pick a variant or add straight to your cart.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  const value = e.target.value;
                  setSearchTerm(value);
                  scheduleSearchUrlSync(selectedCategory, value, sortBy);
                }}
                placeholder="Search products..."
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-[var(--border)] bg-[var(--background-card)] text-sm text-[var(--foreground)]"
              />
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal size={16} className="text-[var(--foreground-muted)]" />
              <select
                value={sortBy}
                onChange={(e) => {
                  const value = e.target.value;
                  setSortBy(value);
                  syncUrl(selectedCategory, searchTerm, value);
                }}
                className="rounded-xl border border-[var(--border)] bg-[var(--background-card)] px-3 py-2 text-sm text-[var(--foreground)]"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              syncUrl('all', searchTerm, sortBy);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition ${
              selectedCategory === 'all'
                ? 'bg-[var(--primary)] text-white'
                : 'bg-[var(--background-secondary)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
            }`}
          >
            All
          </button>
          {categories.map((cat) => (
            <button
              type="button"
              key={cat.id}
              onClick={() => {
                setSelectedCategory(cat.id);
                syncUrl(cat.id, searchTerm, sortBy);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition ${
                selectedCategory === cat.id
                  ? 'bg-[var(--primary)] text-white'
                  : 'bg-[var(--background-secondary)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
              }`}
            >
              {cat.name}
            </button>
          ))}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
            >
              <X size={13} /> Clear filters
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] animate-pulse"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-10 text-center space-y-3">
            <p className="text-base font-semibold text-[var(--foreground)]">
              No matching products found
            </p>
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white"
            >
              Reset Catalog Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product as any} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-[var(--border)] border-t-[var(--primary)] rounded-full animate-spin" />
        </div>
      }
    >
      <ProductsCatalogContent />
    </Suspense>
  );
}
