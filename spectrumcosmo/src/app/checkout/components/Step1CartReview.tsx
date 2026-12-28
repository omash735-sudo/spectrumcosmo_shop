'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  Tag,
  Gift,
  Check,
  Loader2,
  ArrowRight,
  Shield,
  Lock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCart } from '@/components/storefront/CartProvider';
import { useCurrency } from '@/components/storefront/CurrencyProvider';
import { formatCurrencyAmount } from '@/lib/currency';

interface Step1CartReviewProps {
  promoCode: string;
  onPromoCodeChange: (code: string) => void;
  promoDiscount: number;
  onPromoDiscountChange: (discount: number) => void;
  referralCode: string;
  onReferralCodeChange: (code: string) => void;
  referralDiscount: number;
  onReferralDiscountChange: (discount: number) => void;
  onNext: () => void;
  isSubmitting: boolean;
}

export default function Step1CartReview({
  promoCode,
  onPromoCodeChange,
  promoDiscount,
  onPromoDiscountChange,
  referralCode,
  onReferralCodeChange,
  referralDiscount,
  onReferralDiscountChange,
  onNext,
  isSubmitting,
}: Step1CartReviewProps) {
  const { items, updateQuantity, removeItem } = useCart();
  const { currency, rates } = useCurrency();

  const [promoStatus, setPromoStatus] = useState<{
    valid: boolean;
    message?: string;
    discount?: number;
  } | null>(null);
  const [validatingPromo, setValidatingPromo] = useState(false);

  const [referralStatus, setReferralStatus] = useState<{
    valid: boolean;
    message?: string;
    discount?: number;
  } | null>(null);
  const [validatingReferral, setValidatingReferral] = useState(false);

  const fxRate = rates[currency] ?? 1;
  const subtotal = items.reduce(
    (sum, item) => sum + item.priceUsd * fxRate * item.quantity,
    0
  );
  const totalDiscount = promoDiscount + referralDiscount;
  const netSubtotal = Math.max(0, subtotal - totalDiscount);

  const validatePromoCode = async () => {
    const trimmed = promoCode.trim();
    if (!trimmed) return;

    setValidatingPromo(true);
    setPromoStatus(null);
    try {
      const res = await fetch('/api/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: trimmed,
          subtotal,
          currency,
        }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        const discountValue = Number(data.discountAmount ?? data.discount ?? 0);
        onPromoDiscountChange(discountValue);
        setPromoStatus({
          valid: true,
          discount: discountValue,
          message: data.message || 'Promo code applied',
        });
        toast.success('Promo code applied');
      } else {
        onPromoDiscountChange(0);
        setPromoStatus({
          valid: false,
          message: data.error || data.message || 'Invalid promo code',
        });
      }
    } catch {
      onPromoDiscountChange(0);
      setPromoStatus({
        valid: false,
        message: 'Could not validate promo code',
      });
    } finally {
      setValidatingPromo(false);
    }
  };

  const validateReferralCode = async () => {
    const trimmed = referralCode.trim();
    if (!trimmed) return;

    setValidatingReferral(true);
    setReferralStatus(null);
    try {
      const res = await fetch('/api/referrals/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: trimmed,
          subtotal,
          currency,
        }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        const discountValue = Number(data.discountAmount ?? data.discount ?? 0);
        onReferralDiscountChange(discountValue);
        setReferralStatus({
          valid: true,
          discount: discountValue,
          message: data.message || 'Referral code applied',
        });
        toast.success('Referral code applied');
      } else {
        onReferralDiscountChange(0);
        setReferralStatus({
          valid: false,
          message: data.error || data.message || 'Invalid referral code',
        });
      }
    } catch {
      onReferralDiscountChange(0);
      setReferralStatus({
        valid: false,
        message: 'Could not validate referral code',
      });
    } finally {
      setValidatingReferral(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="bg-[var(--background-card)] rounded-2xl border border-[var(--border)] p-8 sm:p-12 text-center">
        <div className="w-16 h-16 rounded-full bg-[var(--background-secondary)] flex items-center justify-center mx-auto mb-4">
          <ShoppingBag size={28} className="text-[var(--foreground-muted)]" />
        </div>
        <h2 className="text-xl font-bold text-[var(--foreground)] mb-2">Your cart is empty</h2>
        <p className="text-sm text-[var(--foreground-muted)] mb-6">
          Add products before continuing to checkout.
        </p>
        <Link
          href="/products"
          className="inline-flex items-center gap-2 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white px-6 py-3 rounded-xl font-semibold transition"
        >
          Browse Products <ArrowRight size={16} />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] overflow-hidden">
        <div className="px-4 sm:px-6 py-3 sm:py-4 border-b border-[var(--border)] bg-[var(--background-secondary)] flex items-center justify-between">
          <h2 className="font-semibold text-[var(--foreground)] flex items-center gap-2">
            <ShoppingBag size={18} className="text-[var(--primary)]" />
            Cart Items ({items.length})
          </h2>
          <span className="text-xs text-[var(--foreground-muted)]">{currency}</span>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {items.map((item) => {
            const unitPrice = item.priceUsd * fxRate;
            const lineTotal = unitPrice * item.quantity;
            return (
              <div
                key={item.id}
                className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="w-16 h-16 rounded-xl bg-[var(--background-secondary)] overflow-hidden flex-shrink-0 border border-[var(--border)]">
                  {item.imageUrl ? (
                    <Image
                      src={item.imageUrl}
                      alt={item.name}
                      width={64}
                      height={64}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <ShoppingBag size={20} className="text-[var(--foreground-muted)]" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[var(--foreground)] text-sm sm:text-base truncate">
                    {item.name}
                  </p>
                  <p className="text-xs text-[var(--foreground-muted)] mt-0.5">
                    {formatCurrencyAmount(unitPrice, currency)} each
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--background)]">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, Math.max(1, item.quantity - 1))}
                      disabled={item.quantity <= 1}
                      className="p-2 text-[var(--foreground-muted)] hover:text-[var(--foreground)] disabled:opacity-40"
                      aria-label="Decrease quantity"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="px-3 text-sm font-medium text-[var(--foreground)]">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.id, item.quantity + 1)}
                      className="p-2 text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      aria-label="Increase quantity"
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  <div className="text-right min-w-[90px]">
                    <p className="text-sm font-semibold text-[var(--foreground)]">
                      {formatCurrencyAmount(lineTotal, currency)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition"
                    aria-label={`Remove ${item.name}`}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] p-4 sm:p-5 space-y-3">
          <label className="text-sm font-semibold text-[var(--foreground)] flex items-center gap-2">
            <Tag size={16} className="text-[var(--primary)]" />
            Promo Code
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={promoCode}
              onChange={(e) => {
                onPromoCodeChange(e.target.value);
                if (promoDiscount > 0) onPromoDiscountChange(0);
              }}
              placeholder="Enter promo code"
              className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)]"
            />
            <button
              type="button"
              onClick={validatePromoCode}
              disabled={validatingPromo || !promoCode.trim()}
              className="px-4 py-2.5 rounded-xl bg-[var(--background-secondary)] border border-[var(--border)] text-sm font-medium text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
            >
              {validatingPromo ? <Loader2 size={16} className="animate-spin" /> : 'Apply'}
            </button>
          </div>
          {promoStatus && (
            <p
              className={`text-xs flex items-center gap-1.5 ${
                promoStatus.valid
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {promoStatus.valid && <Check size={14} />}
              <span>
                {promoStatus.message}
                {promoStatus.valid && promoDiscount > 0
                  ? ` (-${formatCurrencyAmount(promoDiscount, currency)})`
                  : ''}
              </span>
            </p>
          )}
        </div>

        <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] p-4 sm:p-5 space-y-3">
          <label className="text-sm font-semibold text-[var(--foreground)] flex items-center gap-2">
            <Gift size={16} className="text-[var(--primary)]" />
            Referral Code
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={referralCode}
              onChange={(e) => {
                onReferralCodeChange(e.target.value);
                if (referralDiscount > 0) onReferralDiscountChange(0);
              }}
              placeholder="Enter referral code"
              className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-[var(--border)] bg-[var(--background)] text-[var(--foreground)]"
            />
            <button
              type="button"
              onClick={validateReferralCode}
              disabled={validatingReferral || !referralCode.trim()}
              className="px-4 py-2.5 rounded-xl bg-[var(--background-secondary)] border border-[var(--border)] text-sm font-medium text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
            >
              {validatingReferral ? <Loader2 size={16} className="animate-spin" /> : 'Apply'}
            </button>
          </div>
          {referralStatus && (
            <p
              className={`text-xs flex items-center gap-1.5 ${
                referralStatus.valid
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              {referralStatus.valid && <Check size={14} />}
              <span>
                {referralStatus.message}
                {referralStatus.valid && referralDiscount > 0
                  ? ` (-${formatCurrencyAmount(referralDiscount, currency)})`
                  : ''}
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] p-4 sm:p-6 space-y-2.5 text-sm">
        <div className="flex justify-between">
          <span className="text-[var(--foreground-muted)]">Subtotal</span>
          <span className="font-medium text-[var(--foreground)]">
            {formatCurrencyAmount(subtotal, currency)}
          </span>
        </div>

        {promoDiscount > 0 && (
          <div className="flex justify-between text-green-600 dark:text-green-400">
            <span>Promo Discount</span>
            <span>- {formatCurrencyAmount(promoDiscount, currency)}</span>
          </div>
        )}

        {referralDiscount > 0 && (
          <div className="flex justify-between text-green-600 dark:text-green-400">
            <span>Referral Discount</span>
            <span>- {formatCurrencyAmount(referralDiscount, currency)}</span>
          </div>
        )}

        {totalDiscount > 0 && (
          <div className="flex justify-between text-green-700 dark:text-green-300 font-medium">
            <span>Total Savings</span>
            <span>- {formatCurrencyAmount(totalDiscount, currency)}</span>
          </div>
        )}

        <div className="border-t border-[var(--border)] pt-3 flex justify-between font-bold">
          <span className="text-[var(--foreground)]">Estimated Subtotal</span>
          <span className="text-[var(--primary)] text-lg">
            {formatCurrencyAmount(netSubtotal, currency)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--foreground-muted)]">
        <div className="flex items-center gap-1">
          <Lock size={12} className="text-green-600 dark:text-green-400" />
          Guest Checkout Enabled
        </div>
        <div className="w-px h-4 bg-[var(--border)]" />
        <div className="flex items-center gap-1">
          <Shield size={12} className="text-green-600 dark:text-green-400" />
          Multi-Currency Pricing
        </div>
      </div>

      <button
        type="button"
        onClick={onNext}
        disabled={isSubmitting}
        className="w-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white py-3.5 rounded-xl font-semibold transition disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-[var(--primary)]/20"
      >
        Continue to Customer Details
        <ArrowRight size={18} />
      </button>
    </div>
  );
}
