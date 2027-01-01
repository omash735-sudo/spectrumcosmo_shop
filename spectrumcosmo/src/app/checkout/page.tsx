'use client';

import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCart } from '@/components/storefront/CartProvider';
import { useCurrency } from '@/components/storefront/CurrencyProvider';
import { formatCurrencyAmount } from '@/lib/currency';
import { orderService } from '@/lib/services/orderService';
import { CheckoutFormData, PaymentProvider } from '@/lib/types/order';
import CheckoutStepper from './components/CheckoutStepper';
import Step1CartReview from './components/Step1CartReview';
import Step2CustomerInfo from './components/Step2CustomerInfo';
import Step3OrderReview from './components/Step3OrderReview';

const AUTO_PROVIDERS = new Set(['paychangu', 'onekhusa']);
const PENDING_PAYMENT_KEY = 'spectrumcosmo_pending_payment';

const INITIAL_FORM: CheckoutFormData = {
  name: '',
  email: '',
  phone: '',
  location: '',
  notes: '',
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

  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<CheckoutFormData>(INITIAL_FORM);
  const [preferredCourier, setPreferredCourier] = useState('');

  const [promoCode, setPromoCode] = useState('');
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [referralCode, setReferralCode] = useState('');
  const [referralDiscount, setReferralDiscount] = useState(0);

  const [paymentProviders, setPaymentProviders] = useState<{
    automatic: PaymentProvider[];
    manual: PaymentProvider[];
  } | null>(null);
  const [selectedPaymentProvider, setSelectedPaymentProvider] =
    useState<PaymentProvider | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitLockRef = useRef(false);
  const attemptRef = useRef<{ fingerprint: string; txRef: string } | null>(null);

  const fxRate = rates[currency] ?? 1;

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.priceUsd * fxRate * item.quantity, 0),
    [items, fxRate]
  );

  const discountAmount = promoDiscount + referralDiscount;
  const taxableSubtotal = Math.max(0, subtotal - discountAmount);

  // Courier fee stays "To be confirmed" (0) until courier quotes are wired; adjust if needed.
  const deliveryFee = 0;
  const taxRate = 0;
  const taxName = 'Tax';
  const taxAmount = useMemo(
    () => Number(((taxableSubtotal * taxRate) / 100).toFixed(2)),
    [taxableSubtotal, taxRate]
  );
  const finalTotal = Math.max(0, taxableSubtotal + deliveryFee + taxAmount);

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
        finalTotal,
        lines: items.map((item) => {
          const raw = item as any;
          return {
            p: String(raw.productId ?? item.id),
            v: raw.variantId ? String(raw.variantId) : null,
            q: item.quantity,
          };
        }),
      }),
    [currency, providerKey, preferredCourier, finalTotal, items]
  );

  useEffect(() => {
    let cancelled = false;
    const loadProviders = async () => {
      try {
        const res = await fetch(`/api/payment-providers?currency=${currency}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        setPaymentProviders({
          automatic: data.automatic || [],
          manual: data.manual || [],
        });
      } catch (err) {
        console.error('Failed to load initial payment providers:', err);
      }
    };
    loadProviders();
    return () => {
      cancelled = true;
    };
  }, [currency]);

  const handleUpdateForm = useCallback(
    (field: keyof CheckoutFormData, value: string) => {
      setForm((prev) => ({ ...prev, [field]: value }));
    },
    []
  );

  const handleConfirmOrder = async () => {
    if (submitLockRef.current || isSubmitting) return;

    if (items.length === 0) {
      setError('Your cart is empty.');
      setCurrentStep(1);
      return;
    }

    if (!selectedPaymentProvider) {
      setError('Please select a payment method before confirming.');
      setCurrentStep(2);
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

      const payload = {
        customer_name: form.name.trim(),
        customer_email: form.email.trim(),
        phone_number: form.phone.trim(),
        delivery_address: form.location.trim(),
        notes: form.notes.trim(),
        custom_delivery_method: preferredCourier.trim(),
        payment_method: providerKey || String(selectedPaymentProvider.name),
        payment_provider_id: selectedPaymentProvider.id,
        currency,
        tx_ref: attemptTxRef,
        idempotency_key: attemptTxRef,
        subtotal,
        discount_amount: discountAmount,
        delivery_fee: deliveryFee,
        tax_amount: taxAmount,
        total_amount: finalTotal,
        promo_code: promoCode.trim() || undefined,
        referral_code: referralCode.trim() || undefined,
        items: items.map((item) => {
          const raw = item as any;
          return {
            product_id: String(raw.productId ?? item.id),
            variant_id: raw.variantId ?? null,
            product_name: item.name,
            quantity: item.quantity,
            unit_price: Number((item.priceUsd * fxRate).toFixed(2)),
            total_price: Number((item.priceUsd * fxRate * item.quantity).toFixed(2)),
            image_url: item.imageUrl,
            selected_size: raw.selectedSize ?? null,
            selected_color: raw.selectedColor ?? null,
          };
        }),
      };

      const created: any = await orderService.createOrder(payload as any);
      const orderId = created?.id || created?.order?.id;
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
            tx_ref: String(serverTxRef),
            rail: railParam,
            provider: isAutomated ? providerKey : undefined,
            currency,
          })
        );
      } catch {
        // Ignore storage quota or private-browsing failures
      }

      attemptRef.current = null;
      clearCart();
      toast.success('Order created. Proceeding to payment...');

      const params = new URLSearchParams({ orderId: String(orderId) });
      if (serverTxRef) params.set('tx_ref', String(serverTxRef));
      params.set('rail', railParam);
      if (isAutomated && providerKey) {
        params.set('provider', providerKey);
      }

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

  return (
    <div className="min-h-screen bg-[var(--background)] py-6 sm:py-10 px-3 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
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
              Checkout
            </h1>
          </div>
          <div className="text-right text-xs sm:text-sm text-[var(--foreground-muted)]">
            <span>Estimated Total: </span>
            <strong className="text-[var(--primary)] tabular-nums">
              {formatCurrencyAmount(finalTotal, currency)}
            </strong>
          </div>
        </div>

        <CheckoutStepper currentStep={currentStep} />

        {error && currentStep === 3 && (
          <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {currentStep === 1 && (
          <Step1CartReview
            promoCode={promoCode}
            onPromoCodeChange={setPromoCode}
            promoDiscount={promoDiscount}
            onPromoDiscountChange={setPromoDiscount}
            referralCode={referralCode}
            onReferralCodeChange={setReferralCode}
            referralDiscount={referralDiscount}
            onReferralDiscountChange={setReferralDiscount}
            onNext={() => {
              setError(null);
              setCurrentStep(2);
            }}
            isSubmitting={isSubmitting}
          />
        )}

        {currentStep === 2 && (
          <Step2CustomerInfo
            form={form}
            onUpdateForm={handleUpdateForm}
            preferredCourier={preferredCourier}
            onPreferredCourierChange={setPreferredCourier}
            paymentProviders={paymentProviders}
            selectedPaymentProvider={selectedPaymentProvider}
            onSelectPaymentProvider={setSelectedPaymentProvider}
            onNext={() => {
              setError(null);
              setCurrentStep(3);
            }}
            onPrev={() => {
              setError(null);
              setCurrentStep(1);
            }}
            isSubmitting={isSubmitting}
            error={error}
            orderTotal={finalTotal}
          />
        )}

        {currentStep === 3 && (
          <Step3OrderReview
            form={form}
            customDeliveryMethod={preferredCourier}
            selectedPaymentProvider={selectedPaymentProvider}
            subtotal={subtotal}
            deliveryFee={deliveryFee}
            discountAmount={discountAmount}
            taxAmount={taxAmount}
            taxRate={taxRate}
            taxName={taxName}
            finalTotal={finalTotal}
            onConfirm={handleConfirmOrder}
            onBack={() => {
              setError(null);
              setCurrentStep(2);
            }}
            isSubmitting={isSubmitting}
            error={error}
          />
        )}

        {isSubmitting && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <div className="rounded-2xl bg-[var(--background-card)] border border-[var(--border)] px-6 py-5 flex items-center gap-3 shadow-xl">
              <Loader2 className="animate-spin text-[var(--primary)]" size={20} />
              <span className="text-sm font-medium text-[var(--foreground)]">
                Creating your order...
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
