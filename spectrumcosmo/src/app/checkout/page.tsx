'use client';

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Loader2,
  MessageCircle,
  Trash2,
  ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useCart } from '@/components/storefront/CartProvider';
import { useCurrency } from '@/components/storefront/CurrencyProvider';
import { formatCurrencyAmount } from '@/lib/currency';
import { orderService } from '@/lib/services/orderService';
import { CheckoutFormData, PaymentProvider } from '@/lib/types/order';

const AUTO_PROVIDERS = new Set(['paychangu', 'onekhusa']);
const PENDING_PAYMENT_KEY = 'spectrumcosmo_pending_payment';
const CHECKOUT_DRAFT_KEY = 'spectrumcosmo_checkout_draft';
// Spectrum Cosmo WhatsApp support & order handoff (0893160202 -> 265893160202)
const WHATSAPP_NUMBER = '265893160202';

const INITIAL_FORM: CheckoutFormData = {
  name: '',
  email: '',
  phone: '',
  location: '',
  notes: '',
};

type CheckoutDraft = CheckoutFormData & {
  preferredCourier?: string;
};

function createAttemptTxRef(): string {
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()
      : Math.random().toString(36).slice(2, 12).toUpperCase();
  return `SC-${Date.now()}-${suffix}`;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, clearCart } = useCart();
  const { currency, rates } = useCurrency();

  const [form, setForm] = useState<CheckoutFormData>(INITIAL_FORM);
  const [preferredCourier, setPreferredCourier] = useState('');
  const [hasDraft, setHasDraft] = useState(false);

  const [showPromoBox, setShowPromoBox] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string | null>(null);
  const [promoDiscountMwk, setPromoDiscountMwk] = useState(0);
  const [validatingPromo, setValidatingPromo] = useState(false);
  const [promoFeedback, setPromoFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [referralCode, setReferralCode] = useState('');

  const [paymentProviders, setPaymentProviders] = useState<{
    automatic: PaymentProvider[];
    manual: PaymentProvider[];
  }>({ automatic: [], manual: [] });
  const [loadingProviders, setLoadingProviders] = useState(true);
  const [selectedPaymentProvider, setSelectedPaymentProvider] =
    useState<PaymentProvider | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitLockRef = useRef(false);
  const attemptRef = useRef<{ fingerprint: string; txRef: string } | null>(null);

  const fxRate = rates[currency] ?? 1;

  // Load saved guest draft once on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CHECKOUT_DRAFT_KEY);
      if (!raw) return;
      const draft: CheckoutDraft = JSON.parse(raw);
      if (draft && (draft.name || draft.phone || draft.location || draft.email)) {
        setForm({
          name: draft.name || '',
          email: draft.email || '',
          phone: draft.phone || '',
          location: draft.location || '',
          notes: draft.notes || '',
        });
        setPreferredCourier(draft.preferredCourier || '');
        setHasDraft(true);
      }
    } catch {
      // Ignore malformed draft
    }
  }, []);

  // Save guest draft on change (non-sensitive contact/delivery only)
  useEffect(() => {
    const hasAny =
      form.name.trim() ||
      form.phone.trim() ||
      form.email.trim() ||
      form.location.trim() ||
      preferredCourier.trim();

    try {
      if (hasAny) {
        const draft: CheckoutDraft = { ...form, preferredCourier };
        localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
        setHasDraft(true);
      }
    } catch {
      // Ignore quota errors
    }
  }, [form, preferredCourier]);

  const handleClearDraft = () => {
    try {
      localStorage.removeItem(CHECKOUT_DRAFT_KEY);
    } catch {
      // Ignore
    }
    setForm(INITIAL_FORM);
    setPreferredCourier('');
    setHasDraft(false);
    toast.success('Saved details cleared');
  };

  useEffect(() => {
    let cancelled = false;
    const loadProviders = async () => {
      setLoadingProviders(true);
      try {
        const res = await fetch(`/api/payment-providers?currency=${currency}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const autoList: PaymentProvider[] = data.automatic || [];
        const manualList: PaymentProvider[] = data.manual || [];
        setPaymentProviders({ automatic: autoList, manual: manualList });

        setSelectedPaymentProvider((prev) => prev ?? autoList[0] ?? manualList[0] ?? null);
      } catch (err) {
        console.error('Failed to load payment providers:', err);
      } finally {
        if (!cancelled) setLoadingProviders(false);
      }
    };
    loadProviders();
    return () => {
      cancelled = true;
    };
  }, [currency]);

  const subtotalMwk = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + Number((item as any).priceMwk ?? item.priceUsd ?? 0) * item.quantity,
        0
      ),
    [items]
  );

  // Reset applied promo if cart subtotal changes
  useEffect(() => {
    if (!appliedPromoCode) return;
    setAppliedPromoCode(null);
    setPromoDiscountMwk(0);
    setPromoFeedback({ ok: false, text: 'Cart changed — re-apply promo code.' });
  }, [subtotalMwk, appliedPromoCode]);

  const effectiveDiscountMwk = appliedPromoCode ? promoDiscountMwk : 0;
  const subtotalDisplay = useMemo(() => subtotalMwk * fxRate, [subtotalMwk, fxRate]);
  const discountDisplay = useMemo(
    () => Math.min(subtotalDisplay, effectiveDiscountMwk * fxRate),
    [subtotalDisplay, effectiveDiscountMwk, fxRate]
  );
  const deliveryFee = 0; // Confirmed by server / courier quote
  const finalTotalDisplay = Math.max(0, subtotalDisplay - discountDisplay + deliveryFee);

  const handleApplyPromo = async () => {
    const code = promoCode.trim().toUpperCase();
    if (!code || validatingPromo) return;

    setValidatingPromo(true);
    setPromoFeedback(null);

    try {
      const productIds = items.map((item) => String((item as any).productId ?? item.id));
      const res = await fetch('/api/validate-promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          cartTotal: subtotalMwk,
          productIds,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data?.valid) {
        setAppliedPromoCode(null);
        setPromoDiscountMwk(0);
        setPromoFeedback({ ok: false, text: data?.error || 'Invalid or expired promo code' });
        return;
      }

      const discountMwk = Math.max(0, Math.min(subtotalMwk, Number(data.discountAmount ?? 0)));
      const normalizedCode = data.promoCode?.code || code;
      setPromoCode(normalizedCode);
      setAppliedPromoCode(normalizedCode);
      setPromoDiscountMwk(discountMwk);
      setPromoFeedback({
        ok: true,
        text: `Applied ${normalizedCode} (-${formatCurrencyAmount(discountMwk * fxRate, currency)})`,
      });
      toast.success('Promo code applied');
    } catch {
      setAppliedPromoCode(null);
      setPromoDiscountMwk(0);
      setPromoFeedback({ ok: false, text: 'Could not validate promo code' });
    } finally {
      setValidatingPromo(false);
    }
  };

  const providerKey = useMemo(
    () =>
      String(
        selectedPaymentProvider?.code ||
          selectedPaymentProvider?.id ||
          selectedPaymentProvider?.name ||
          ''
      ).toLowerCase(),
    [selectedPaymentProvider]
  );

  const attemptFingerprint = useMemo(
    () =>
      JSON.stringify({
        currency,
        providerKey,
        courier: preferredCourier.trim(),
        subtotalMwk,
        promo: appliedPromoCode || '',
        referral: referralCode.trim().toUpperCase(),
        lines: items.map((item) => {
          const raw = item as any;
          return {
            p: String(raw.productId ?? item.id),
            v: raw.variantId ? String(raw.variantId) : null,
            q: item.quantity,
          };
        }),
      }),
    [currency, providerKey, preferredCourier, subtotalMwk, appliedPromoCode, referralCode, items]
  );

  const handleUpdateForm = useCallback((field: keyof CheckoutFormData, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const whatsappUrl = useMemo(() => {
    const lines = items.map((i) => `- ${i.name} x${i.quantity}`).join('\n');
    const msg = `Hi Spectrum Cosmo! I need help with my order:\n${lines || '(No items yet)'}\nTotal: ${formatCurrencyAmount(finalTotalDisplay, currency)}\nArea: ${form.location || 'Blantyre / Lilongwe'}`;
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
  }, [items, finalTotalDisplay, currency, form.location]);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || isSubmitting) return;

    if (items.length === 0) {
      setError('Your cart is empty.');
      return;
    }

    if (!form.name.trim() || !form.phone.trim() || !form.location.trim()) {
      setError('Please enter your name, phone number, and delivery area.');
      return;
    }

    if (!selectedPaymentProvider) {
      setError('Please select a payment method.');
      return;
    }

    if (!attemptRef.current || attemptRef.current.fingerprint !== attemptFingerprint) {
      attemptRef.current = {
        fingerprint: attemptFingerprint,
        txRef: createAttemptTxRef(),
      };
    }

    const attemptTxRef = attemptRef.current.txRef;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setError(null);

    try {
      const isAutomated =
        selectedPaymentProvider.type === 'automatic' || AUTO_PROVIDERS.has(providerKey);

      const totalMwk = Math.max(0, subtotalMwk - effectiveDiscountMwk + deliveryFee);

      const payload = {
        customer_name: form.name.trim(),
        customer_email: form.email.trim() || undefined,
        phone_number: form.phone.trim(),
        delivery_address: form.location.trim(),
        notes: form.notes.trim(),
        custom_delivery_method: preferredCourier.trim() || 'Blantyre / Lilongwe Delivery',
        payment_method: providerKey || String(selectedPaymentProvider.name),
        payment_provider_id: selectedPaymentProvider.id,
        currency,
        tx_ref: attemptTxRef,
        idempotency_key: attemptTxRef,
        subtotal: subtotalMwk,
        discount_amount: effectiveDiscountMwk,
        delivery_fee: deliveryFee,
        tax_amount: 0,
        total_amount: totalMwk,
        promo_code: appliedPromoCode || undefined,
        referral_code: referralCode.trim().toUpperCase() || undefined,
        items: items.map((item) => {
          const raw = item as any;
          const unitMwk = Number(raw.priceMwk ?? item.priceUsd ?? 0);
          return {
            product_id: String(raw.productId ?? item.id),
            variant_id: raw.variantId ?? null,
            product_name: item.name,
            quantity: item.quantity,
            unit_price: unitMwk,
            total_price: unitMwk * item.quantity,
            image_url: raw.imageUrl ?? raw.image_url,
            selected_size: raw.selectedSize ?? null,
            selected_color: raw.selectedColor ?? null,
          };
        }),
      };

      const created = await orderService.createOrder(payload as any);
      const orderId = created?.id || created?.order?.id;
      const receiptToken = created?.receipt_token || created?.order?.receipt_token;
      const serverTxRef =
        created?.tx_ref || created?.txRef || created?.order?.tx_ref || attemptTxRef;

      if (!orderId) {
        throw new Error('Order was created without an order ID.');
      }

      const railParam = isAutomated ? 'automated' : 'manual';

      try {
        sessionStorage.setItem(
          PENDING_PAYMENT_KEY,
          JSON.stringify({
            orderId: String(orderId),
            receipt_token: receiptToken ? String(receiptToken) : undefined,
            tx_ref: String(serverTxRef),
            rail: railParam,
            provider: isAutomated ? providerKey : undefined,
            currency,
          })
        );
      } catch {
        // Ignore storage errors
      }

      attemptRef.current = null;
      clearCart();
      toast.success('Order created! Complete payment next.');

      const params = new URLSearchParams({ orderId: String(orderId) });
      if (receiptToken) params.set('token', String(receiptToken));
      if (serverTxRef) params.set('tx_ref', String(serverTxRef));
      params.set('rail', railParam);
      if (isAutomated && providerKey) params.set('provider', providerKey);

      router.push(`/checkout/payment?${params.toString()}`);
    } catch (err: any) {
      const msg = err?.message || 'Failed to create order. Please try again.';
      setError(msg);
      toast.error(msg);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const allProviders = [...paymentProviders.automatic, ...paymentProviders.manual];

  if (items.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
        <h1 className="text-2xl font-bold text-[var(--foreground)] mb-2">Your cart is empty</h1>
        <p className="text-sm text-[var(--foreground-muted)] mb-6">
          Add your favorite anime merch to check out in seconds.
        </p>
        <Link
          href="/products"
          className="rounded-xl bg-[var(--primary)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
        >
          Browse Products
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)] py-6 sm:py-10 px-3 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/products"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[var(--foreground-muted)] hover:text-[var(--primary)] mb-1"
            >
              <ArrowLeft size={14} />
              Continue Shopping
            </Link>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--foreground)]">
              Express Checkout
            </h1>
            <p className="text-xs sm:text-sm text-[var(--foreground-muted)] mt-0.5">
              No account needed · Blantyre &amp; Lilongwe delivery
            </p>
          </div>
          {hasDraft && (
            <button
              type="button"
              onClick={handleClearDraft}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--foreground-muted)] hover:text-red-500 transition-colors"
            >
              <Trash2 size={14} />
              Clear saved details
            </button>
          )}
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-800">
            <AlertCircle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Contact & Delivery */}
          <div className="lg:col-span-7 space-y-5">
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-4 sm:p-6 space-y-4">
              <h2 className="text-base sm:text-lg font-semibold text-[var(--foreground)]">
                1. Contact &amp; Delivery
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--foreground-muted)] mb-1">
                    Full Name *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => handleUpdateForm('name', e.target.value)}
                    placeholder="e.g. Chimwemwe Banda"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--foreground-muted)] mb-1">
                    Phone / WhatsApp *
                  </label>
                  <input
                    required
                    type="tel"
                    value={form.phone}
                    onChange={(e) => handleUpdateForm('phone', e.target.value)}
                    placeholder="099 / 088 ..."
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--foreground-muted)] mb-1">
                  City &amp; Area (Blantyre / Lilongwe) *
                </label>
                <input
                  required
                  value={form.location}
                  onChange={(e) => handleUpdateForm('location', e.target.value)}
                  placeholder="e.g. Falls Estate, Lilongwe or Limbe, Blantyre"
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[var(--foreground-muted)] mb-1">
                    Email (optional for receipt)
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => handleUpdateForm('email', e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--foreground-muted)] mb-1">
                    Preferred Courier / Pickup (optional)
                  </label>
                  <input
                    value={preferredCourier}
                    onChange={(e) => setPreferredCourier(e.target.value)}
                    placeholder="e.g. Door delivery / Pickup"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--foreground-muted)] mb-1">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => handleUpdateForm('notes', e.target.value)}
                  placeholder="Size preference, landmark, or delivery timing..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2 text-sm focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-4 sm:p-6 space-y-3">
              <h2 className="text-base sm:text-lg font-semibold text-[var(--foreground)]">
                2. Payment Method
              </h2>

              {loadingProviders ? (
                <div className="space-y-2">
                  <div className="h-12 rounded-xl bg-[var(--background-secondary)] animate-pulse" />
                  <div className="h-12 rounded-xl bg-[var(--background-secondary)] animate-pulse" />
                </div>
              ) : allProviders.length === 0 ? (
                <p className="text-sm text-[var(--foreground-muted)]">
                  No payment methods available right now. Use WhatsApp below to complete your order.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {allProviders.map((provider) => {
                    const active = selectedPaymentProvider?.id === provider.id;
                    return (
                      <button
                        key={provider.id}
                        type="button"
                        onClick={() => setSelectedPaymentProvider(provider)}
                        className={`text-left rounded-xl border p-3.5 transition-all min-h-[56px] ${
                          active
                            ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                            : 'border-[var(--border)] hover:border-[var(--primary)]/40'
                        }`}
                      >
                        <div className="text-sm font-semibold text-[var(--foreground)]">
                          {provider.name}
                        </div>
                        <div className="text-xs text-[var(--foreground-muted)]">
                          {provider.type === 'automatic'
                            ? 'Instant checkout'
                            : 'Manual proof of payment'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right: Order Summary & Submit */}
          <div className="lg:col-span-5 space-y-4">
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-4 sm:p-6 space-y-4 sticky top-6">
              <h2 className="text-base sm:text-lg font-semibold text-[var(--foreground)]">
                Order Summary ({items.reduce((s, i) => s + i.quantity, 0)})
              </h2>

              <ul className="divide-y divide-[var(--border)] max-h-60 overflow-y-auto pr-1">
                {items.map((item) => {
                  const unitMwk = Number((item as any).priceMwk ?? item.priceUsd ?? 0);
                  return (
                    <li key={item.id} className="py-2.5 flex justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--foreground)] truncate">
                          {item.name}
                        </p>
                        <p className="text-xs text-[var(--foreground-muted)]">
                          Qty {item.quantity}
                          {item.selectedSize ? ` · ${item.selectedSize}` : ''}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums whitespace-nowrap">
                        {formatCurrencyAmount(unitMwk * item.quantity * fxRate, currency)}
                      </span>
                    </li>
                  );
                })}
              </ul>

              {/* Toggleable Promo / Reward + Optional Referral Attribution */}
              <div className="border-t border-[var(--border)] pt-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowPromoBox((v) => !v)}
                  className="text-xs font-medium text-[var(--primary)] hover:underline"
                >
                  {showPromoBox
                    ? 'Hide promo / referral codes'
                    : 'Have a promo, reward, or referral code?'}
                </button>

                {showPromoBox && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={promoCode}
                        onChange={(e) => {
                          setPromoCode(e.target.value.toUpperCase());
                          if (appliedPromoCode) {
                            setAppliedPromoCode(null);
                            setPromoDiscountMwk(0);
                          }
                        }}
                        placeholder="Promo or reward code"
                        className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs uppercase focus:outline-none focus:border-[var(--primary)]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        disabled={validatingPromo || !promoCode.trim()}
                        className="rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] px-3.5 py-2 text-xs font-semibold text-[var(--foreground)] disabled:opacity-50"
                      >
                        {validatingPromo ? '...' : 'Apply'}
                      </button>
                    </div>

                    {promoFeedback && (
                      <p
                        className={`text-xs flex items-center gap-1 ${
                          promoFeedback.ok ? 'text-emerald-600' : 'text-red-500'
                        }`}
                      >
                        {promoFeedback.ok && <Check size={13} />}
                        <span>{promoFeedback.text}</span>
                      </p>
                    )}

                    <div>
                      <input
                        type="text"
                        value={referralCode}
                        onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                        placeholder="Referred by a friend? (optional)"
                        className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs uppercase focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="border-t border-[var(--border)] pt-3 space-y-1.5 text-sm">
                <div className="flex justify-between text-[var(--foreground-muted)]">
                  <span>Subtotal</span>
                  <span className="tabular-nums">
                    {formatCurrencyAmount(subtotalDisplay, currency)}
                  </span>
                </div>
                {discountDisplay > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount{appliedPromoCode ? ` (${appliedPromoCode})` : ''}</span>
                    <span className="tabular-nums">
                      -{formatCurrencyAmount(discountDisplay, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[var(--foreground-muted)]">
                  <span>Delivery</span>
                  <span>To be confirmed</span>
                </div>
                <div className="flex justify-between text-base font-bold text-[var(--foreground)] pt-2 border-t border-[var(--border)]">
                  <span>Total</span>
                  <span className="text-[var(--primary)] tabular-nums">
                    {formatCurrencyAmount(finalTotalDisplay, currency)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !selectedPaymentProvider}
                className="w-full rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] disabled:opacity-50 text-white font-semibold py-3.5 text-sm flex items-center justify-center gap-2 min-h-[48px] transition-colors"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Creating order...
                  </>
                ) : (
                  'Place Order & Pay'
                )}
              </button>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full rounded-xl border border-emerald-500/60 text-emerald-600 hover:bg-emerald-50 font-medium py-3 text-sm flex items-center justify-center gap-2 min-h-[44px] transition-colors"
              >
                <MessageCircle size={17} />
                Order / Help on WhatsApp
              </a>

              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--foreground-muted)]">
                <ShieldCheck size={13} />
                Totals are verified on our server in MWK
              </div>
            </section>
          </div>
        </form>
      </div>
    </div>
  );
}
