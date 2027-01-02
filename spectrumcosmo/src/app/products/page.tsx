'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import ProductCard, { ProductCardProduct } from '@/components/storefront/ProductCard';

interface CatalogProduct extends ProductCardProduct {
  id: string;
  name?: string | null;
  description?: string | null;
  price: number | string;
  compare_price?: number | string | null;
  currency?: string;
  image_url?: string | null;
  category_id?: string | number | null;
  category_name?: string | null;
  category_slug?: string | null;
  stock_quantity?: number | string | null;
  is_featured?: boolean;
}

interface CategoryOption {
  id: string | number;
  name: string;
  slug?: string;
}

const SEARCH_URL_DEBOUNCE_MS = 275;

function matchesSelectedCategoryOption(cat: CategoryOption, selected: string): boolean {
  if (!selected || selected === 'all') return false;
  const normalized = selected.trim().toLowerCase();
  return (
    String(cat.id) === selected ||
    String(cat.name || '').trim().toLowerCase() === normalized ||
    String(cat.slug || '').trim().toLowerCase() === normalized
  );
}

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
          const list = Array.isArray(pData)
            ? pData
            : Array.isArray(pData?.products)
            ? pData.products
            : [];
          if (!cancelled) setProducts(list);
        }
        if (categoriesRes.ok) {
          const cData = await categoriesRes.json();
          const list = Array.isArray(cData)
            ? cData
            : Array.isArray(cData?.categories)
            ? cData.categories
            : [];
          if (!cancelled) setCategories(list);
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
    const normalizedCategory = selectedCategory.trim().toLowerCase();

    const matchedOption = categories.find((cat) =>
      matchesSelectedCategoryOption(cat, selectedCategory)
    );

    const list = products.filter((item) => {
      if (!item) return false;

      const itemCatId = String(item.category_id ?? '');
      const itemCatName = String(item.category_name ?? '').trim().toLowerCase();
      const itemCatSlug = String(item.category_slug ?? '').trim().toLowerCase();

      const matchesCategory =
        selectedCategory === 'all' ||
        itemCatId === selectedCategory ||
        itemCatName === normalizedCategory ||
        itemCatSlug === normalizedCategory ||
        (matchedOption
          ? itemCatId === String(matchedOption.id) ||
            itemCatName === String(matchedOption.name || '').trim().toLowerCase()
          : false);

      const itemName = String(item.name ?? '').toLowerCase();
      const itemDesc = String(item.description ?? '').toLowerCase();
      const matchesSearch = !q || itemName.includes(q) || itemDesc.includes(q);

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
  }, [products, categories, selectedCategory, searchTerm, sortBy]);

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
          {categories.map((cat) => {
            const isActive = matchesSelectedCategoryOption(cat, selectedCategory);
            const nextValue = cat.slug || String(cat.id);
            return (
              <button
                type="button"
                key={String(cat.id)}
                onClick={() => {
                  setSelectedCategory(nextValue);
                  syncUrl(nextValue, searchTerm, sortBy);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition ${
                  isActive
                    ? 'bg-[var(--primary)] text-white'
                    : 'bg-[var(--background-secondary)] text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
                }`}
              >
                {cat.name}
              </button>
            );
          })}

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
              <ProductCard key={String(product.id)} product={product} />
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
