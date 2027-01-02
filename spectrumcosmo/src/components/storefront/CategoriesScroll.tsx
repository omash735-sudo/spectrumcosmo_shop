'use client';

import Link from 'next/link';
import Image from 'next/image';
import { FolderOpen, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { useRef, useState, useEffect, useMemo, useCallback } from 'react';

type Category = {
  id: number | string;
  name: string;
  slug?: string;
  image_url?: string | null;
  is_active?: boolean;
  sort_order?: number;
  product_count?: number;
};

export default function CategoriesScroll({ categories }: { categories: Category[] }) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [showLeft, setShowLeft] = useState(false);
  const [showRight, setShowRight] = useState(false);

  const visibleCategories = useMemo(
    () =>
      Array.isArray(categories)
        ? categories.filter((c) => c && c.is_active !== false)
        : [],
    [categories]
  );

  const checkScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    setShowLeft(el.scrollLeft > 8);
    setShowRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    checkScroll();

    el.addEventListener('scroll', checkScroll, { passive: true });
    window.addEventListener('resize', checkScroll);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(checkScroll);
      observer.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
      observer?.disconnect();
    };
  }, [visibleCategories, checkScroll]);

  const scroll = (dir: 'left' | 'right') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir === 'left' ? -el.clientWidth * 0.75 : el.clientWidth * 0.75,
      behavior: 'smooth',
    });
  };

  if (!visibleCategories.length) return null;

  return (
    <section aria-label="Shop by Category" className="font-sans">
      <div className="flex items-end justify-between gap-4 mb-5 md:mb-6">
        <div className="min-w-0">
          <span className="inline-block text-[var(--primary)] text-[11px] md:text-xs font-semibold uppercase tracking-[0.18em] mb-1.5">
            Browse
          </span>
          <h2 className="text-2xl md:text-3xl font-bold text-[var(--foreground)] leading-tight tracking-tight">
            Shop by Category
          </h2>
        </div>
        <Link
          href="/products"
          className="group inline-flex items-center gap-1.5 shrink-0 text-sm font-semibold text-[var(--foreground-muted)] hover:text-[var(--primary)] transition-colors"
        >
          View All
          <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
        </Link>
      </div>

      <div className="relative">
        {showLeft && (
          <button
            type="button"
            onClick={() => scroll('left')}
            className="absolute left-0 top-[42%] -translate-y-1/2 -translate-x-3 z-10 hidden md:flex items-center justify-center w-10 h-10 rounded-full bg-[var(--background-card)] border border-[var(--border)] shadow-md hover:bg-[var(--primary)] hover:text-white hover:border-[var(--primary)] transition-colors"
            aria-label="Scroll categories left"
          >
            <ChevronLeft size={18} />
          </button>
        )}
        {showRight && (
          <button
            type="button"
            onClick={() => scroll('right')}
            className="absolute right-0 top-[42%] -translate-y-1/2 translate-x-3 z-10 hidden md:flex items-center justify-center w-10 h-10 rounded-full bg-[var(--background-card)] border border-[var(--border)] shadow-md hover:bg-[var(--primary)] hover:text-white hover:border-[var(--primary)] transition-colors"
            aria-label="Scroll categories right"
          >
            <ChevronRight size={18} />
          </button>
        )}

        <div
          ref={scrollContainerRef}
          className="flex items-start gap-3 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {visibleCategories.map((cat, idx) => {
            const categoryParam = cat.slug || cat.name || String(cat.id);
            const itemCount = typeof cat.product_count === 'number' ? cat.product_count : 0;

            return (
              <Link
                key={String(cat.id)}
                href={`/products?category=${encodeURIComponent(categoryParam)}`}
                className="group flex-shrink-0 w-[112px] sm:w-[132px] md:w-[152px] snap-start flex flex-col items-center text-center"
              >
                <div className="relative w-full aspect-square rounded-2xl overflow-hidden bg-[var(--background-secondary)] border border-[var(--border)] transition-[border-color,box-shadow] duration-300 group-hover:border-[var(--primary)]/40 group-hover:shadow-lg">
                  {cat.image_url ? (
                    <Image
                      src={cat.image_url}
                      alt={cat.name || 'Category'}
                      fill
                      loading={idx < 4 ? 'eager' : 'lazy'}
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                      sizes="(max-width: 639px) 112px, (max-width: 767px) 132px, 152px"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[var(--primary)]/10 to-[var(--primary)]/5">
                      <FolderOpen size={26} className="text-[var(--primary)]" />
                    </div>
                  )}
                </div>
                <div className="mt-2.5 w-full px-1">
                  <h3 className="font-semibold text-[var(--foreground)] text-sm group-hover:text-[var(--primary)] transition-colors line-clamp-1">
                    {cat.name || 'Category'}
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
      </div>
    </section>
  );
}
