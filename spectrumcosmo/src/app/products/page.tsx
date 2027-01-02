'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, ChevronDown, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import ProductCard, { type ProductCardProduct } from '@/components/storefront/ProductCard';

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
  featured_rank?: number | null;
  featured_order?: number | null;
  created_at?: string | null;
  sales_count?: number | null;
  sold_count?: number | null;
  order_count?: number | null;
}

interface CategoryOption {
  id: string | number;
  name: string;
  slug?: string;
  is_active?: boolean;
}

type SortOption = 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'best-selling';

const SORT_LABELS: Record<SortOption, string> = {
  featured: 'Featured',
  newest: 'Newest Arrivals',
  'price-asc': 'Price: Low to High',
  'price-desc': 'Price: High to Low',
  'best-selling': 'Best Selling',
};

const SEARCH_URL_DEBOUNCE_MS = 275;

function parseSort(raw: string | null): SortOption {
  if (
    raw === 'featured' ||
    raw === 'newest' ||
    raw === 'price-asc' ||
    raw === 'price-desc' ||
    raw === 'best-selling'
  ) {
    return raw;
  }
  return 'featured';
}

function matchesSelectedCategoryOption(cat: CategoryOption, selected: string): boolean {
  if (!selected || selected === 'all') return false;
  const normalized = selected.trim().toLowerCase();
  return (
    String(cat.id) === selected ||
    String(cat.name || '').trim().toLowerCase() === normalized ||
    String(cat.slug || '').trim().toLowerCase() === normalized
  );
}

function getSalesScore(item: CatalogProduct): number {
  const candidates = [item.sales_count, item.sold_count, item.order_count];
  for (const val of candidates) {
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
}

function getCreatedTimestamp(item: CatalogProduct): number {
  if (item.created_at) {
    const parsed = Date.parse(item.created_at);
    if (Number.isFinite(parsed)) return parsed;
  }
  const numericId = Number(item.id);
  return Number.isFinite(numericId) ? numericId : 0;
}

function CatalogSkeletonGrid() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
      {Array.from({ length: 10 }).map((_, idx) => (
        <div
          key={idx}
          className="h-72 rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] animate-pulse"
        />
      ))}
    </div>
  );
}

function ProductsCatalogContent() {
  const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';
  const router = useRouter();
  const searchParams = useSearchParams();

  const urlCategory = searchParams.get('category') || 'all';
  const urlQuery = searchParams.get('q') || '';
  const urlSort = parseSort(searchParams.get('sort'));

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState(urlCategory);
  const [searchTerm, setSearchTerm] = useState(urlQuery);
  const [sortBy, setSortBy] = useState<SortOption>(urlSort);
  const [panelOpen, setPanelOpen] = useState(false);

  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const isTypingRef = useRef(false);

  useEffect(() => {
    setSelectedCategory(urlCategory);
    setSortBy(urlSort);
    if (!isTypingRef.current) {
      setSearchTerm(urlQuery);
    }
  }, [urlCategory, urlQuery, urlSort]);

  useEffect(() => {
    if (!panelOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setPanelOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPanelOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [panelOpen]);

  const clearPendingSearchSync = useCallback(() => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
  }, []);

  useEffect(() => clearPendingSearchSync, [clearPendingSearchSync]);

  const syncUrl = useCallback(
    (nextCategory: string, nextQuery: string, nextSort: SortOption) => {
      clearPendingSearchSync();
      const params = new URLSearchParams();
      if (nextCategory && nextCategory !== 'all') params.set('category', nextCategory);
      if (nextQuery.trim()) params.set('q', nextQuery.trim());
      if (nextSort !== 'featured') params.set('sort', nextSort);

      const queryString = params.toString();
      router.replace(queryString ? `/products?${queryString}` : '/products', {
        scroll: false,
      });
    },
    [clearPendingSearchSync, router]
  );

  const scheduleSearchUrlSync = useCallback(
    (nextCategory: string, nextQuery: string, nextSort: SortOption) => {
      clearPendingSearchSync();
      searchDebounceRef.current = setTimeout(() => {
        isTypingRef.current = false;
        syncUrl(nextCategory, nextQuery, nextSort);
      }, SEARCH_URL_DEBOUNCE_MS);
    },
    [clearPendingSearchSync, syncUrl]
  );

  useEffect(() => {
    const controller = new AbortController();
    const loadCatalog = async () => {
      setLoading(true);
      try {
        const [productsRes, categoriesRes] = await Promise.all([
          fetch(`${API_BASE}/api/products`, { cache: 'no-store', signal: controller.signal }),
          fetch(`${API_BASE}/api/categories`, { cache: 'no-store', signal: controller.signal }),
        ]);

        if (productsRes.ok) {
          const pData = await productsRes.json();
          const list = Array.isArray(pData)
            ? pData
            : Array.isArray(pData?.products)
            ? pData.products
            : [];
          if (!controller.signal.aborted) setProducts(list);
        }
        if (categoriesRes.ok) {
          const cData = await categoriesRes.json();
          const list = Array.isArray(cData)
            ? cData
            : Array.isArray(cData?.categories)
            ? cData.categories
            : [];
          if (!controller.signal.aborted) {
            setCategories(list.filter((c: CategoryOption) => c && c.is_active !== false));
          }
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          console.error('Failed to load catalog:', err);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    void loadCatalog();
    return () => controller.abort();
  }, [API_BASE]);

  const hasAnyConfiguredFeatured = useMemo(
    () => products.some((p) => Boolean(p?.is_featured)),
    [products]
  );

  const hasAnySalesData = useMemo(
    () => products.some((p) => getSalesScore(p) > 0),
    [products]
  );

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
    if (sortBy === 'newest') {
      return [...list].sort((a, b) => getCreatedTimestamp(b) - getCreatedTimestamp(a));
    }
    if (sortBy === 'best-selling') {
      if (!hasAnySalesData) {
        return [...list].sort(
          (a, b) =>
            Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured)) ||
            getCreatedTimestamp(b) - getCreatedTimestamp(a)
        );
      }
      return [...list].sort(
        (a, b) =>
          getSalesScore(b) - getSalesScore(a) ||
          Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured))
      );
    }

    if (!hasAnyConfiguredFeatured) {
      return [...list].sort((a, b) => getCreatedTimestamp(b) - getCreatedTimestamp(a));
    }
    return [...list].sort((a, b) => {
      const featDiff = Number(Boolean(b.is_featured)) - Number(Boolean(a.is_featured));
      if (featDiff !== 0) return featDiff;
      const rankA = Number.isFinite(Number(a.featured_rank ?? a.featured_order))
        ? Number(a.featured_rank ?? a.featured_order)
        : Number.MAX_SAFE_INTEGER;
      const rankB = Number.isFinite(Number(b.featured_rank ?? b.featured_order))
        ? Number(b.featured_rank ?? b.featured_order)
        : Number.MAX_SAFE_INTEGER;
      if (rankA !== rankB) return rankA - rankB;
      return getCreatedTimestamp(b) - getCreatedTimestamp(a);
    });
  }, [
    products,
    categories,
    selectedCategory,
    searchTerm,
    sortBy,
    hasAnyConfiguredFeatured,
    hasAnySalesData,
  ]);

  const activeCategoryLabel = useMemo(() => {
    if (selectedCategory === 'all') return '';
    const match = categories.find((c) => matchesSelectedCategoryOption(c, selectedCategory));
    return match?.name || selectedCategory;
  }, [categories, selectedCategory]);

  const activeFilterCount =
    (selectedCategory !== 'all' ? 1 : 0) + (sortBy !== 'featured' ? 1 : 0);

  const handleSelectCategory = (nextValue: string) => {
    setSelectedCategory(nextValue);
    syncUrl(nextValue, searchTerm, sortBy);
  };

  const handleSelectSort = (nextSort: SortOption) => {
    setSortBy(nextSort);
    syncUrl(selectedCategory, searchTerm, nextSort);
  };

  const handleClearSearch = () => {
    isTypingRef.current = false;
    setSearchTerm('');
    syncUrl(selectedCategory, '', sortBy);
  };

  const handleClearFilters = () => {
    clearPendingSearchSync();
    isTypingRef.current = false;
    setSelectedCategory('all');
    setSearchTerm('');
    setSortBy('featured');
    setPanelOpen(false);
    router.replace('/products', { scroll: false });
  };

  const hasActiveFilters =
    selectedCategory !== 'all' || Boolean(searchTerm.trim()) || sortBy !== 'featured';

  const customOrderHref = searchTerm.trim()
    ? `/custom-orders?q=${encodeURIComponent(searchTerm.trim())}`
    : '/custom-orders';

  return (
    <div className="min-h-screen bg-[var(--background)] py-6 sm:py-10 px-3 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-5">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
              Storefront Catalog
            </h1>
            <p className="text-sm text-[var(--foreground-muted)] mt-1">
              Blantyre &amp; Lilongwe anime drops — pick a variant or add straight to your cart.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  const value = e.target.value;
                  isTypingRef.current = true;
                  setSearchTerm(value);
                  scheduleSearchUrlSync(selectedCategory, value, sortBy);
                }}
                placeholder="Search products..."
                className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-xl border border-[var(--border)] bg-[var(--background-card)] text-sm text-[var(--foreground)]"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--foreground-muted)] hover:bg-[var(--background-secondary)] hover:text-[var(--foreground)]"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="relative shrink-0" ref={panelRef}>
              <button
                type="button"
                onClick={() => setPanelOpen((prev) => !prev)}
                aria-expanded={panelOpen}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--background-card)] px-3.5 py-2 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)] transition"
              >
                <SlidersHorizontal size={16} />
                <span>Filter &amp; Sort</span>
                {activeFilterCount > 0 && (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--primary)] px-1.5 text-[11px] font-bold text-white tabular-nums">
                    {activeFilterCount}
                  </span>
                )}
                <ChevronDown
                  size={15}
                  className={`transition-transform ${panelOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {panelOpen && (
                <div
                  role="dialog"
                  aria-label="Filter and sort products"
                  className="fixed inset-x-3 bottom-3 z-40 rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-4 shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:mt-2 sm:w-80 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                    <span className="text-sm font-bold text-[var(--foreground)]">
                      Filter &amp; Sort
                    </span>
                    <button
                      type="button"
                      onClick={() => setPanelOpen(false)}
                      className="rounded-lg p-1.5 text-[var(--foreground-muted)] hover:bg-[var(--background-secondary)]"
                      aria-label="Close filter panel"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                      Sort By
                    </p>
                    <div className="grid grid-cols-1 gap-1">
                      {(Object.keys(SORT_LABELS) as SortOption[]).map((key) => {
                        const active = sortBy === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => handleSelectSort(key)}
                            className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-sm transition ${
                              active
                                ? 'bg-[var(--primary)]/10 font-semibold text-[var(--primary)]'
                                : 'text-[var(--foreground)] hover:bg-[var(--background-secondary)]'
                            }`}
                          >
                            <span>{SORT_LABELS[key]}</span>
                            {active && <Check size={15} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                      Category
                    </p>
                    <div className="max-h-52 overflow-y-auto space-y-1 pr-1">
                      <button
                        type="button"
                        onClick={() => handleSelectCategory('all')}
                        className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-sm transition ${
                          selectedCategory === 'all'
                            ? 'bg-[var(--primary)]/10 font-semibold text-[var(--primary)]'
                            : 'text-[var(--foreground)] hover:bg-[var(--background-secondary)]'
                        }`}
                      >
                        <span>All Gear</span>
                        {selectedCategory === 'all' && <Check size={15} />}
                      </button>
                      {categories.map((cat) => {
                        const nextValue = cat.slug || String(cat.id);
                        const active = matchesSelectedCategoryOption(cat, selectedCategory);
                        return (
                          <button
                            key={String(cat.id)}
                            type="button"
                            onClick={() => handleSelectCategory(nextValue)}
                            className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 text-sm transition ${
                              active
                                ? 'bg-[var(--primary)]/10 font-semibold text-[var(--primary)]'
                                : 'text-[var(--foreground)] hover:bg-[var(--background-secondary)]'
                            }`}
                          >
                            <span>{cat.name}</span>
                            {active && <Check size={15} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="min-h-[40px] px-3 text-xs font-semibold text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                    >
                      Reset all
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelOpen(false)}
                      className="min-h-[40px] rounded-xl bg-[var(--primary)] px-4 text-xs font-semibold text-white"
                    >
                      Show {filteredProducts.length} items
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[var(--foreground-muted)] tabular-nums">
              {loading
                ? 'Loading catalog…'
                : `${filteredProducts.length} ${filteredProducts.length === 1 ? 'item' : 'items'}`}
            </span>

            {activeCategoryLabel && (
              <button
                type="button"
                onClick={() => handleSelectCategory('all')}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[var(--primary)]/10 px-3 text-xs font-semibold text-[var(--primary)]"
              >
                {activeCategoryLabel} <X size={12} />
              </button>
            )}

            {sortBy !== 'featured' && (
              <button
                type="button"
                onClick={() => handleSelectSort('featured')}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--background-card)] px-3 text-xs font-medium text-[var(--foreground)]"
              >
                {SORT_LABELS[sortBy]} <X size={12} />
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex min-h-[32px] items-center gap-1 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-full"
            >
              <X size={13} /> Clear filters
            </button>
          )}
        </div>

        {loading ? (
          <CatalogSkeletonGrid />
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-10 text-center space-y-4">
            <div className="space-y-1">
              <p className="text-base font-semibold text-[var(--foreground)]">
                No matching products found
              </p>
              <p className="text-sm text-[var(--foreground-muted)]">
                Try another filter, or ask us to source or make what you have in mind.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--background)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                Reset Catalog Filters
              </button>
              <Link
                href={customOrderHref}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
              >
                <Sparkles size={15} />
                Request a Custom Order
              </Link>
            </div>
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
        <div className="min-h-screen bg-[var(--background)] py-6 sm:py-10 px-3 sm:px-6 lg:px-8">
          <div className="max-w-7xl mx-auto">
            <CatalogSkeletonGrid />
          </div>
        </div>
      }
    >
      <ProductsCatalogContent />
    </Suspense>
  );
}
