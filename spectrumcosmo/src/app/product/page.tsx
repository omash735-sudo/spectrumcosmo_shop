 'use client';

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import toast from 'react-hot-toast';
import StarRating from '@/components/ui/StarRating';
import CurrencyPrice from '@/components/storefront/CurrencyPrice';
import AddToCartButton from '@/components/storefront/AddToCartButton';
import ProductReviews from '@/components/storefront/ProductReviews';
import ShareButton from '@/components/storefront/ShareButton';
import ProductViewTracker from '@/components/storefront/ProductViewTracker';
import ContinueShopping from '@/components/storefront/ContinueShopping';
import QuantitySelector from '@/components/storefront/QuantitySelector';
import {
  Heart,
  Shield,
  Truck,
  RotateCcw,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Check,
  MessageCircle,
} from 'lucide-react';

interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  compare_price: number | null;
  currency: string;
  image_url: string | null;
  category_id: string | null;
  status: string;
  stock_quantity: number;
  is_featured: boolean;
  sku: string | null;
  created_at: Date;
}

interface Variant {
  id: string;
  size: string | null;
  color: string | null;
  price_override: number | null;
  compare_price_override: number | null;
  stock_quantity: number;
  sku: string | null;
  image_url: string | null;
  gallery_images: string[] | null;
  is_active: boolean;
  display_order: number;
}

interface DbReview {
  id: number;
  customer_name: string;
  rating: number;
  review_text: string;
  created_at: Date;
}

function ProductDetailSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-10">
        <div className="h-5 w-36 rounded bg-[var(--background-secondary)] animate-pulse mb-4 sm:mb-6" />

        <div className="grid lg:grid-cols-2 gap-6 sm:gap-10 lg:gap-16">
          <div className="space-y-3">
            <div className="h-[300px] sm:h-[400px] lg:h-[550px] rounded-xl sm:rounded-2xl bg-[var(--background-secondary)] border border-[var(--border)] animate-pulse" />
            <div className="flex gap-2">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg bg-[var(--background-secondary)] border border-[var(--border)] animate-pulse shrink-0"
                />
              ))}
            </div>
          </div>

          <div className="space-y-4 sm:space-y-5">
            <div className="h-9 sm:h-11 w-3/4 rounded-lg bg-[var(--background-secondary)] animate-pulse" />
            <div className="h-5 w-44 rounded bg-[var(--background-secondary)] animate-pulse" />
            <div className="h-9 w-36 rounded-lg bg-[var(--background-secondary)] animate-pulse" />

            <div className="space-y-2 pt-1">
              <div className="h-4 w-full rounded bg-[var(--background-secondary)] animate-pulse" />
              <div className="h-4 w-5/6 rounded bg-[var(--background-secondary)] animate-pulse" />
            </div>

            <div className="space-y-2 pt-2">
              <div className="h-4 w-14 rounded bg-[var(--background-secondary)] animate-pulse" />
              <div className="flex gap-2">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-10 w-14 rounded-lg bg-[var(--background-secondary)] border border-[var(--border)] animate-pulse"
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-3">
              <div className="h-12 flex-1 rounded-xl bg-[var(--background-secondary)] animate-pulse" />
              <div className="h-12 w-full sm:w-32 rounded-xl bg-[var(--background-secondary)] border border-[var(--border)] animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ProductDetailContent() {
  const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';
  const searchParams = useSearchParams();
  const router = useRouter();
  const id = searchParams.get('id');

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<DbReview[]>([]);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<Variant | null>(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isWishlisted, setIsWishlisted] = useState(false);

  useEffect(() => {
    if (!id) {
      router.replace('/products');
      return;
    }

    const fetchData = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/products/${id}`);
        if (res.ok) {
          const data = await res.json();
          setProduct(data.product);
          setReviews(data.reviews || []);
          const loadedVariants: Variant[] = (data.variants || []).filter(
            (v: Variant) => v.is_active !== false
          );
          setVariants(loadedVariants);
          setRelatedProducts(data.relatedProducts || []);

          if (loadedVariants.length > 0) {
            const first = loadedVariants[0];
            setSelectedVariant(first);
            setSelectedSize(first.size);
            setSelectedColor(first.color);
          }
        }
      } catch (err) {
        console.error('Failed to fetch product:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [id, router, API_BASE]);

  useEffect(() => {
    if (!id) return;
    try {
      const saved = JSON.parse(localStorage.getItem('spectrumcosmo_wishlist') || '[]');
      setIsWishlisted(Array.isArray(saved) && saved.includes(id));
    } catch {
      setIsWishlisted(false);
    }
  }, [id]);

  useEffect(() => {
    if (variants.length === 0) return;
    const match =
      variants.find(
        (v) =>
          (selectedSize ? v.size === selectedSize : true) &&
          (selectedColor ? v.color === selectedColor : true)
      ) ||
      variants.find((v) => selectedColor && v.color === selectedColor) ||
      variants.find((v) => selectedSize && v.size === selectedSize) ||
      variants[0];

    setSelectedVariant(match || null);
  }, [selectedSize, selectedColor, variants]);

  const handleToggleWishlist = () => {
    if (!product) return;
    try {
      const raw = JSON.parse(localStorage.getItem('spectrumcosmo_wishlist') || '[]');
      const list: string[] = Array.isArray(raw) ? raw : [];
      const next = list.includes(product.id)
        ? list.filter((item) => item !== product.id)
        : [...list, product.id];
      localStorage.setItem('spectrumcosmo_wishlist', JSON.stringify(next));
      const added = next.includes(product.id);
      setIsWishlisted(added);
      toast.success(added ? 'Saved to wishlist' : 'Removed from wishlist');
    } catch {
      toast.error('Could not update wishlist');
    }
  };

  const displayImages = useMemo(() => {
    const allImages: string[] = [];
    if (selectedColor) {
      variants
        .filter((v) => v.color === selectedColor)
        .forEach((v) => {
          if (v.image_url && !allImages.includes(v.image_url)) allImages.push(v.image_url);
          v.gallery_images?.forEach((img) => {
            if (!allImages.includes(img)) allImages.push(img);
          });
        });
    }
    if (allImages.length === 0) {
      if (product?.image_url) allImages.push(product.image_url);
      variants.forEach((v) => {
        if (v.image_url && !allImages.includes(v.image_url)) allImages.push(v.image_url);
        v.gallery_images?.forEach((img) => {
          if (!allImages.includes(img)) allImages.push(img);
        });
      });
    }
    return allImages;
  }, [product, variants, selectedColor]);

  useEffect(() => {
    if (currentImageIndex >= displayImages.length && displayImages.length > 0) {
      setCurrentImageIndex(0);
    }
  }, [currentImageIndex, displayImages.length]);

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    setCurrentImageIndex(0);
  };

  const activeStock = useMemo(() => {
    if (selectedVariant) return Number(selectedVariant.stock_quantity || 0);
    if (variants.length > 0) {
      return variants.reduce((sum, v) => sum + (v.stock_quantity || 0), 0);
    }
    return Number(product?.stock_quantity || 0);
  }, [selectedVariant, variants, product]);

  useEffect(() => {
    if (activeStock > 0 && quantity > activeStock) {
      setQuantity(activeStock);
    }
  }, [activeStock, quantity]);

  const handleIncrement = () => {
    if (quantity < activeStock) setQuantity((prev) => prev + 1);
  };

  const handleDecrement = () => {
    if (quantity > 1) setQuantity((prev) => prev - 1);
  };

  const nextImage = () => {
    if (displayImages.length <= 1) return;
    setCurrentImageIndex((prev) => (prev + 1) % displayImages.length);
  };

  const prevImage = () => {
    if (displayImages.length <= 1) return;
    setCurrentImageIndex((prev) => (prev - 1 + displayImages.length) % displayImages.length);
  };

  if (loading) return <ProductDetailSkeleton />;

  if (!product) {
    return (
      <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-[var(--foreground)]">Product Not Found</h1>
          <p className="text-[var(--foreground-muted)] mt-2">
            The product you&apos;re looking for doesn&apos;t exist.
          </p>
          <Link href="/products" className="inline-block mt-4 text-[var(--primary)] hover:underline">
            Browse Products
          </Link>
        </div>
      </div>
    );
  }

  const activePrice = Number(selectedVariant?.price_override ?? product.price ?? 0);
  const activeComparePrice = selectedVariant?.compare_price_override
    ? Number(selectedVariant.compare_price_override)
    : product.compare_price
    ? Number(product.compare_price)
    : null;
  const activeSku = selectedVariant?.sku || product.sku || `SKU-${product.id.slice(0, 8)}`;
  const isInStock = activeStock > 0;

  const variantLabel = [selectedSize, selectedColor].filter(Boolean).join(' / ');
  const cartItemName = variantLabel ? `${product.name} (${variantLabel})` : product.name;
  const currentImage =
    displayImages[currentImageIndex] ||
    selectedVariant?.image_url ||
    product.image_url ||
    '/placeholder-image.jpg';

  const whatsappText = encodeURIComponent(
    `Hi Spectrum Cosmo, I'd like to ask about ${cartItemName} (Qty: ${quantity}).`
  );
  const whatsappHref = `https://wa.me/265893160202?text=${whatsappText}`;

  const totalReviews = reviews.length;
  const avgRating =
    totalReviews > 0 ? reviews.reduce((s, r) => s + r.rating, 0) / totalReviews : 0;

  const sizes = [...new Set(variants.map((v) => v.size).filter((s): s is string => s !== null))];
  const colors = [...new Set(variants.map((v) => v.color).filter((c): c is string => c !== null))];

  const ratingCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  reviews.forEach((r) => {
    const star = Math.floor(r.rating);
    if (star >= 1 && star <= 5) ratingCounts[star as keyof typeof ratingCounts]++;
  });

  const productUrl = `https://spectrumcosmo.shop/product?id=${product.id}`;
  const productForTracking = {
    id: product.id,
    name: product.name,
    price: activePrice,
    image_url: currentImage,
  };

  const trustBadges = [
    { icon: Shield, text: 'Quality Guaranteed' },
    { icon: Truck, text: 'Blantyre & Lilongwe Delivery' },
    { icon: RotateCcw, text: '30-Day Returns' },
    { icon: CheckCircle, text: 'Guest Checkout in MWK' },
  ];

  return (
    <>
      <ProductViewTracker product={productForTracking} />
      <div className="min-h-screen bg-[var(--background)] pb-24 md:pb-10">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-10">
          <div className="mb-4 sm:mb-6">
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 text-sm text-[var(--foreground-muted)] hover:text-[var(--primary)] transition-colors"
            >
              <ChevronLeft size={16} />
              <span>Back to Products</span>
            </Link>
          </div>

          <div className="grid lg:grid-cols-2 gap-6 sm:gap-10 lg:gap-16">
            <div className="relative">
              <div className="sticky top-24">
                <div className="relative h-[300px] sm:h-[400px] lg:h-[550px] rounded-xl sm:rounded-2xl overflow-hidden bg-[var(--background-secondary)]">
                  <Image
                    src={currentImage}
                    alt={cartItemName}
                    fill
                    className="object-cover"
                    priority
                    sizes="(max-width: 768px) 100vw, 50vw"
                  />

                  {!isInStock && (
                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                      <span className="bg-[var(--background-card)] text-[var(--foreground)] px-4 sm:px-6 py-2 sm:py-3 rounded-full font-bold text-sm sm:text-base border border-[var(--border)]">
                        Out of Stock
                      </span>
                    </div>
                  )}
                  {activeComparePrice && activeComparePrice > activePrice && (
                    <div className="absolute top-3 left-3 sm:top-4 sm:left-4 bg-red-500 text-white px-2 py-0.5 sm:px-3 sm:py-1 rounded-full text-xs font-bold">
                      SALE
                    </div>
                  )}
                  {product.is_featured && (
                    <div className="absolute top-3 right-3 sm:top-4 sm:right-4 bg-[var(--primary)] text-white px-2 py-0.5 sm:px-3 sm:py-1 rounded-full text-xs font-bold">
                      Featured
                    </div>
                  )}

                  {displayImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={prevImage}
                        aria-label="Previous image"
                        className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 bg-black/50 hover:bg-black/70 text-white rounded-full transition"
                      >
                        <ChevronLeft size={20} />
                      </button>
                      <button
                        type="button"
                        onClick={nextImage}
                        aria-label="Next image"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 bg-black/50 hover:bg-black/70 text-white rounded-full transition"
                      >
                        <ChevronRight size={20} />
                      </button>
                    </>
                  )}
                </div>

                {displayImages.length > 1 && (
                  <div className="flex gap-2 mt-3 overflow-x-auto pb-2">
                    {displayImages.map((img, index) => (
                      <button
                        type="button"
                        key={index}
                        onClick={() => setCurrentImageIndex(index)}
                        className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden flex-shrink-0 border-2 transition ${
                          currentImageIndex === index
                            ? 'border-[var(--primary)]'
                            : 'border-transparent'
                        }`}
                      >
                        <Image src={img} alt={`Product ${index + 1}`} fill className="object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[var(--foreground)] mb-2 sm:mb-3">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-3 sm:mb-4">
                <StarRating rating={avgRating} />
                <span className="text-sm text-[var(--foreground-muted)]">
                  {avgRating.toFixed(1)} ({totalReviews} {totalReviews === 1 ? 'review' : 'reviews'})
                </span>
                {isInStock && (
                  <span className="text-xs sm:text-sm text-green-600 dark:text-green-400 font-medium">
                    ● In Stock ({activeStock})
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-2 sm:gap-3 mb-4 sm:mb-6">
                <span className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[var(--primary)]">
                  <CurrencyPrice amountUsd={activePrice} />
                </span>
                {activeComparePrice && activeComparePrice > activePrice && (
                  <span className="text-base sm:text-lg text-[var(--foreground-muted)] line-through">
                    <CurrencyPrice amountUsd={activeComparePrice} />
                  </span>
                )}
              </div>

              {product.description && (
                <div className="prose prose-sm text-[var(--foreground-muted)] mb-4 sm:mb-6">
                  <p>{product.description}</p>
                </div>
              )}

              {sizes.length > 0 && (
                <div className="mb-4 sm:mb-5">
                  <p className="text-sm font-medium text-[var(--foreground)] mb-2 sm:mb-3">Size</p>
                  <div className="flex flex-wrap gap-2">
                    {sizes.map((size) => (
                      <button
                        type="button"
                        key={size}
                        onClick={() => setSelectedSize(size)}
                        className={`px-3 sm:px-5 py-1.5 sm:py-2.5 border rounded-lg text-xs sm:text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[var(--primary)] flex items-center justify-center min-h-[36px] sm:min-h-[44px] ${
                          selectedSize === size
                            ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                            : 'border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {colors.length > 0 && (
                <div className="mb-4 sm:mb-5">
                  <p className="text-sm font-medium text-[var(--foreground)] mb-2 sm:mb-3">Color</p>
                  <div className="flex flex-wrap gap-2 sm:gap-3">
                    {colors.map((color) => {
                      const isSelected = selectedColor === color;
                      return (
                        <button
                          type="button"
                          key={color}
                          onClick={() => handleColorSelect(color)}
                          className={`flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[var(--primary)] min-h-[36px] sm:min-h-[44px] border ${
                            isSelected
                              ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                              : 'border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                          }`}
                        >
                          <span>{color}</span>
                          {isSelected && <Check size={12} className="text-[var(--primary)]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div id="stock-status" className="mb-3 sm:mb-4">
                {isInStock ? (
                  <p className="text-xs sm:text-sm text-green-600 dark:text-green-400">
                    ✓ In Stock ({activeStock} available)
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm text-red-600 dark:text-red-400">
                    ✗ Out of Stock
                  </p>
                )}
              </div>

              <QuantitySelector
                quantity={quantity}
                onIncrement={handleIncrement}
                onDecrement={handleDecrement}
                maxQuantity={activeStock}
                isInStock={isInStock}
              />

              <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 mb-6 sm:mb-8">
                <AddToCartButton
                  productId={String(product.id)}
                  variantId={selectedVariant?.id ?? null}
                  productName={cartItemName}
                  imageUrl={currentImage}
                  priceUsd={activePrice}
                  disabled={!isInStock}
                  quantity={quantity}
                  className="flex-1"
                />
                <button
                  type="button"
                  onClick={handleToggleWishlist}
                  className={`flex items-center justify-center gap-2 px-4 py-2.5 border rounded-xl font-medium transition min-h-[44px] ${
                    isWishlisted
                      ? 'border-red-500 text-red-600 bg-red-50 dark:bg-red-950/30'
                      : 'border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                  }`}
                  data-onboarding="wishlist-detail"
                >
                  <Heart size={18} className={isWishlisted ? 'fill-red-500 text-red-500' : ''} />
                  {isWishlisted ? 'Wishlisted' : 'Wishlist'}
                </button>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-2 px-4 py-2.5 border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 rounded-xl font-medium transition min-h-[44px] hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                >
                  <MessageCircle size={18} />
                  WhatsApp
                </a>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:gap-3 mb-5 sm:mb-6 p-3 sm:p-4 bg-[var(--background-secondary)] rounded-xl">
                {trustBadges.map((badge, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 sm:gap-2">
                    <badge.icon size={14} className="text-[var(--primary)] flex-shrink-0" />
                    <span className="text-xs text-[var(--foreground-muted)]">{badge.text}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-[var(--border)] pt-4 sm:pt-5">
                <p className="text-xs sm:text-sm text-[var(--foreground-muted)]">
                  <span className="font-medium text-[var(--foreground)]">SKU:</span> {activeSku}
                </p>
              </div>

              <div className="border-t border-[var(--border)] pt-4 sm:pt-5 mt-4 sm:mt-5">
                <p className="text-sm text-[var(--foreground-muted)] mb-2 sm:mb-3">
                  Share this product:
                </p>
                <div className="flex flex-wrap gap-2">
                  <ShareButton platform="twitter" url={productUrl} title={product.name} />
                  <ShareButton platform="facebook" url={productUrl} />
                  <ShareButton
                    platform="whatsapp"
                    url={productUrl}
                    text={`Check out ${product.name} on SpectrumCosmo!`}
                  />
                  <ShareButton platform="copy" url={productUrl} />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-12 sm:mt-16 pt-6 sm:pt-8 border-t border-[var(--border)]">
            <div className="grid md:grid-cols-3 gap-6 sm:gap-8">
              <div className="md:col-span-1">
                <div className="bg-[var(--background-secondary)] rounded-xl sm:rounded-2xl p-4 sm:p-6 sticky top-24">
                  <h3 className="text-base sm:text-lg font-bold text-[var(--foreground)] mb-3 sm:mb-4">
                    Customer Reviews
                  </h3>
                  <div className="flex items-center gap-2 mb-3 sm:mb-4">
                    <span className="text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
                      {avgRating.toFixed(1)}
                    </span>
                    <StarRating rating={avgRating} />
                  </div>
                  <div className="space-y-2">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = ratingCounts[star as keyof typeof ratingCounts];
                      const percentage = totalReviews > 0 ? (count / totalReviews) * 100 : 0;
                      return (
                        <div key={star} className="flex items-center gap-2 text-xs sm:text-sm">
                          <span className="w-7 sm:w-8 text-[var(--foreground-muted)]">{star} ★</span>
                          <div className="flex-1 h-2 bg-[var(--border)] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-yellow-400 rounded-full"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                          <span className="w-8 sm:w-10 text-right text-[var(--foreground-muted)]">
                            {count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--foreground-muted)] mt-3 sm:mt-4">
                    {totalReviews} total reviews
                  </p>
                </div>
              </div>
              <div className="md:col-span-2">
                {id && (
                  <ProductReviews
                    productId={id}
                    initialReviews={reviews.map((r) => ({
                      ...r,
                      created_at: new Date(r.created_at).toISOString(),
                      customer_name: r.customer_name,
                      review_text: r.review_text,
                    }))}
                  />
                )}
              </div>
            </div>
          </div>

          {relatedProducts.length > 0 && (
            <div className="mt-12 sm:mt-16">
              <h2 className="text-xl sm:text-2xl font-bold text-[var(--foreground)] mb-4 sm:mb-6">
                You May Also Like
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
                {relatedProducts.map((rel) => (
                  <Link key={rel.id} href={`/product?id=${rel.id}`} className="group">
                    <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] overflow-hidden hover:shadow-lg transition-all duration-300">
                      <div className="relative h-40 sm:h-48 bg-[var(--background-secondary)]">
                        <Image
                          src={rel.image_url || '/placeholder-image.jpg'}
                          alt={rel.name}
                          fill
                          className="object-cover group-hover:scale-105 transition duration-500"
                        />
                      </div>
                      <div className="p-2 sm:p-3">
                        <h3 className="font-semibold text-[var(--foreground)] text-xs sm:text-sm line-clamp-1 group-hover:text-[var(--primary)] transition">
                          {rel.name}
                        </h3>
                        <div className="mt-1 text-[var(--primary)] font-bold text-xs sm:text-sm">
                          <CurrencyPrice amountUsd={Number(rel.price ?? 0)} />
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Lightweight sticky mobile action bar (no blur/backdrop animations) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--background-card)] border-t border-[var(--border)] px-3 py-2.5 flex items-center gap-2">
        <div className="min-w-[78px]">
          <p className="text-[10px] text-[var(--foreground-muted)] leading-none">Total</p>
          <p className="text-sm font-bold text-[var(--primary)] leading-tight">
            <CurrencyPrice amountUsd={activePrice * quantity} />
          </p>
        </div>
        <div className="flex-1 min-w-0">
          <AddToCartButton
            productId={String(product.id)}
            variantId={selectedVariant?.id ?? null}
            productName={cartItemName}
            imageUrl={currentImage}
            priceUsd={activePrice}
            disabled={!isInStock}
            quantity={quantity}
            className="w-full"
          />
        </div>
        <a
          href={whatsappHref}
          target="_blank"
          rel="noreferrer"
          aria-label="Ask on WhatsApp"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 shrink-0"
        >
          <MessageCircle size={18} />
        </a>
      </div>

      <ContinueShopping />
    </>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense fallback={<ProductDetailSkeleton />}>
      <ProductDetailContent />
    </Suspense>
  );
}         
