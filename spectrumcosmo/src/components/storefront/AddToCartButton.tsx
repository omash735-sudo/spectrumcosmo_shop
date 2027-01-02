'use client';

import { useEffect, useRef, useState } from 'react';
import { Plus, ShoppingCart, Loader2, CheckCircle } from 'lucide-react';
import { useCart } from '@/components/storefront/CartProvider';

interface AddToCartButtonProps {
  productId: string;
  productName: string;
  imageUrl?: string;
  priceUsd: number;
  variantId?: string | null;
  disabled?: boolean;
  className?: string;
  showIcon?: boolean;
  quantity?: number;
  onSuccess?: () => void;
}

const BASE_BTN_CLASSES =
  'inline-flex min-h-[44px] touch-manipulation items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-[background-color,box-shadow,transform] duration-200 select-none';

export default function AddToCartButton({
  productId,
  productName,
  imageUrl,
  priceUsd,
  variantId = null,
  disabled = false,
  className = '',
  showIcon = true,
  quantity = 1,
  onSuccess,
}: AddToCartButtonProps) {
  const { addItem } = useCart();
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  const handleAddToCart = () => {
    if (disabled || loading) return;

    setLoading(true);
    try {
      const safeQty = Math.max(1, Math.floor(quantity));
      const cartItemId = variantId ? `${productId}__${variantId}` : productId;

      addItem(
        {
          id: cartItemId,
          productId,
          variantId,
          name: productName,
          image_url: imageUrl,
          priceUsd,
        },
        safeQty
      );

      setSuccess(true);
      onSuccess?.();

      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
      resetTimerRef.current = setTimeout(() => {
        setSuccess(false);
      }, 2000);
    } catch (err) {
      console.error('Failed to add to cart:', err);
    } finally {
      setLoading(false);
    }
  };

  if (disabled) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        className={`${BASE_BTN_CLASSES} bg-[var(--background-secondary)] text-[var(--foreground-muted)] border border-[var(--border)] cursor-not-allowed ${className}`}
      >
        Out of Stock
      </button>
    );
  }

  if (success) {
    return (
      <button
        type="button"
        disabled
        aria-live="polite"
        className={`${BASE_BTN_CLASSES} bg-emerald-600 text-white shadow-sm ${className}`}
      >
        <CheckCircle size={16} className="shrink-0" />
        <span>Added to Cart</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleAddToCart}
      disabled={loading}
      aria-busy={loading}
      className={`${BASE_BTN_CLASSES} bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 active:scale-[0.98] text-white shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {loading ? (
        <Loader2 size={16} className="animate-spin shrink-0" />
      ) : showIcon ? (
        <ShoppingCart size={16} className="shrink-0" />
      ) : (
        <Plus size={16} className="shrink-0" />
      )}
      <span>{loading ? 'Adding…' : showIcon ? 'Add to Cart' : 'Add'}</span>
    </button>
  );
}
