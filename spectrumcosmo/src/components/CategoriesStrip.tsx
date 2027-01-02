'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';

export interface CategoryStripItem {
  id: string | number;
  name: string;
  slug?: string | null;
  image_url?: string | null;
  product_count?: number | null;
  is_active?: boolean;
}

interface CategoriesStripProps {
  categories: CategoryStripItem[];
  activeCategory?: string;
  onSelectCategory?: (categoryParam: string) => void;
  showAllGear?: boolean;
  className?: string;
}

const FALLBACK_CAT_IMAGE =
  'https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=300';

function CategoryTileImage({ src, alt }: { src?: string | null; alt: string }) {
  const [imgSrc, setImgSrc] = useState((src || '').trim() || FALLBACK_CAT_IMAGE);
  const [loaded, setLoaded] = useState(false);

  return (
    <div className="relative h-14 w-14 sm:h-16 sm:w-16 shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--background-secondary)]">
      {!loaded && <div className="absolute inset-0 animate-pulse bg-[var(--background-secondary)]" />}
      <Image
        src={imgSrc}
        alt={alt}
        fill
        sizes="64px"
        className={`object-cover transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (imgSrc !== FALLBACK_CAT_IMAGE) setImgSrc(FALLBACK_CAT_IMAGE);
          setLoaded(true);
        }}
      />
    </div>
  );
}

export default function CategoriesStrip({
  categories,
  activeCategory = '',
  onSelectCategory,
  showAllGear = true,
  className = '',
}: CategoriesStripProps) {
  const visibleCategories = categories.filter((c) => c && c.is_active !== false);

  if (!showAllGear && visibleCategories.length === 0) return null;

  const isAllActive = !activeCategory;

  return (
    <nav
      aria-label="Product categories"
      className={`border-b border-[var(--border)] bg-[var(--background)] font-sans ${className}`}
    >
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-3.5">
        <div className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap lg:overflow-visible">
          {showAllGear && (
            <Link
              href="/products"
              onClick={(e) => {
                if (!onSelectCategory) return;
                e.preventDefault();
                onSelectCategory('');
              }}
              className={`snap-start shrink-0 w-[84px] sm:w-[96px] flex flex-col items-center justify-start text-center rounded-xl border p-2 transition-colors min-h-[44px] ${
                isAllActive
                  ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                  : 'border-[var(--border)] bg-[var(--background-card)] text-[var(--foreground)] hover:border-[var(--primary)]'
              }`}
            >
              <div className="flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-xs font-bold text-white">
                ALL
              </div>
              <span className="mt-1.5 w-full line-clamp-2 min-h-[2.25rem] flex items-center justify-center text-xs font-semibold leading-tight">
                All Gear
              </span>
            </Link>
          )}

          {visibleCategories.map((cat) => {
            const param = String(cat.slug || cat.name || cat.id);
            const isActive =
              activeCategory.toLowerCase() === param.toLowerCase() ||
              activeCategory.toLowerCase() === String(cat.id).toLowerCase();

            const content = (
              <>
                <CategoryTileImage src={cat.image_url} alt={cat.name} />
                <span className="mt-1.5 w-full line-clamp-2 min-h-[2.25rem] flex items-center justify-center text-xs font-medium leading-tight">
                  {cat.name}
                </span>
              </>
            );

            const classes = `snap-start shrink-0 w-[84px] sm:w-[96px] flex flex-col items-center justify-start text-center rounded-xl border p-2 transition-colors min-h-[44px] ${
              isActive
                ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                : 'border-[var(--border)] bg-[var(--background-card)] text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
            }`;

            if (onSelectCategory) {
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(param)}
                  className={classes}
                >
                  {content}
                </button>
              );
            }

            return (
              <Link
                key={cat.id}
                href={`/products?category=${encodeURIComponent(param)}`}
                className={classes}
              >
                {content}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
