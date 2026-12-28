'use client';

import { useState } from 'react';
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

  const handleAddToCart = async () => {
    if (disabled) return;

    setLoading(true);
    try {
      const cartItemId = variantId ? `${productId}__${variantId}` : productId;

      addItem(
        {
          id: cartItemId,
          productId,
          variantId,
          name: productName,
          image_url: imageUrl,
          priceUsd,
        } as any,
        quantity
      );

      setSuccess(true);
      if (onSuccess) onSuccess();

      setTimeout(() => {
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
        className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 md:px-6 py-2 sm:py-2.5 md:py-3 rounded-lg sm:rounded-xl font-semibold text-xs sm:text-sm bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 cursor-not-allowed ${className}`}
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
        className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 md:px-6 py-2 sm:py-2.5 md:py-3 rounded-lg sm:rounded-xl font-semibold text-xs sm:text-sm bg-green-500 text-white ${className}`}
      >
        <CheckCircle size={14} className="sm:w-4 sm:h-4 md:w-[18px] md:h-[18px]" />
        <span>Added to Cart</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleAddToCart}
      disabled={loading}
      className={`flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 md:px-6 py-2 sm:py-2.5 md:py-3 rounded-lg sm:rounded-xl font-semibold text-xs sm:text-sm bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white transition-all duration-200 shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {loading ? (
        <Loader2 size={14} className="animate-spin sm:w-4 sm:h-4 md:w-[18px] md:h-[18px]" />
      ) : showIcon ? (
        <ShoppingCart size={14} className="sm:w-4 sm:h-4 md:w-[18px] md:h-[18px]" />
      ) : (
        <Plus size={14} className="sm:w-4 sm:h-4 md:w-[18px] md:h-[18px]" />
      )}
      {loading ? (
        <span>Adding...</span>
      ) : showIcon ? (
        <span>Add to Cart</span>
      ) : (
        <span>Add</span>
      )}
    </button>
  );
}
