'use client';

import { useState, useEffect, useRef } from 'react';
import { User, Mail, Phone, MapPin, MessageSquare, Truck, CreditCard, Loader2, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { CheckoutFormData, PaymentProvider } from '@/lib/types/order';
import { useCurrency } from '@/components/storefront/CurrencyProvider';

interface Step2CustomerInfoProps {
  form: CheckoutFormData;
  onUpdateForm: (field: keyof CheckoutFormData, value: string) => void;
  preferredCourier: string;
  onPreferredCourierChange: (value: string) => void;
  paymentProviders: { automatic: PaymentProvider[]; manual: PaymentProvider[] } | null;
  selectedPaymentProvider: PaymentProvider | null;
  onSelectPaymentProvider: (provider: PaymentProvider | null) => void;
  onNext: () => void;
  onPrev: () => void;
  isSubmitting: boolean;
  error: string | null;
  orderTotal?: number;
}

const currencyToCountry: Record<string, string> = {
  MWK: 'MW',
  USD: 'US',
  ZAR: 'ZA',
  EUR: 'EU',
  NGN: 'NG',
  GBP: 'GB',
  KES: 'KE',
  TZS: 'TZ',
  ZMW: 'ZM',
  ZWL: 'ZW',
};

function normalizePhoneDigits(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('+')) {
    return trimmed.slice(1).replace(/\D/g, '');
  }
  const digits = trimmed.replace(/\D/g, '');
  // Convert local 0-prefixed Malawi numbers (e.g. 0991234567) to 265991234567 for validation
  if (digits.startsWith('0') && digits.length === 10) {
    return `265${digits.slice(1)}`;
  }
  return digits;
}

export default function Step2CustomerInfo({
  form,
  onUpdateForm,
  preferredCourier,
  onPreferredCourierChange,
  paymentProviders,
  selectedPaymentProvider,
  onSelectPaymentProvider,
  onNext,
  onPrev,
  isSubmitting,
  error,
  orderTotal = 0,
}: Step2CustomerInfoProps) {
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [filteredProviders, setFilteredProviders] = useState<PaymentProvider[]>([]);
  const [loadingFiltered, setLoadingFiltered] = useState(false);
  const [routeMessage, setRouteMessage] = useState<string | null>(null);

  const { currency } = useCurrency();
  const customerCountry = currencyToCountry[currency] || 'MW';

  const selectedProviderRef = useRef<PaymentProvider | null>(selectedPaymentProvider);
  selectedProviderRef.current = selectedPaymentProvider;
  const onSelectProviderRef = useRef(onSelectPaymentProvider);
  onSelectProviderRef.current = onSelectPaymentProvider;

  useEffect(() => {
    if (!currency) return;

    let cancelled = false;
    const fetchFilteredProviders = async () => {
      setLoadingFiltered(true);
      setRouteMessage(null);

      try {
        const amount = orderTotal || 1000;
        const res = await fetch(
          `/api/payment-providers?country=${customerCountry}&currency=${currency}&amount=${amount}`,
          { cache: 'no-store' }
        );
        if (!res.ok) throw new Error('Failed to fetch payment providers');
        const data = await res.json();
        if (cancelled) return;

        const allProviders: PaymentProvider[] = [
          ...(data.automatic || []),
          ...(data.manual || []),
        ];
        setFilteredProviders(allProviders);
        setRouteMessage(data.no_route_message || null);

        const current = selectedProviderRef.current;
        if (current && allProviders.length > 0 && !allProviders.some((p) => p.id === current.id)) {
          onSelectProviderRef.current(null);
        }
      } catch {
        if (cancelled) return;
        const fallback = [
          ...(paymentProviders?.automatic || []),
          ...(paymentProviders?.manual || []),
        ];
        setFilteredProviders(fallback);
      } finally {
        if (!cancelled) setLoadingFiltered(false);
      }
    };

    fetchFilteredProviders();
    return () => {
      cancelled = true;
    };
  }, [currency, customerCountry, orderTotal, paymentProviders]);

  const validateField = (field: string, value: string): string => {
    switch (field) {
      case 'name':
        return value.trim().length < 2 ? 'Full name is required' : '';
      case 'email':
        if (!value.trim()) return 'Email is required';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Enter a valid email address';
        return '';
      case 'phone': {
        if (!value.trim()) return 'Phone number is required';
        const digits = normalizePhoneDigits(value);
        if (digits.length < 9 || digits.length > 15) {
          return 'Enter a valid phone number (e.g. +265 991 234 567 or 0991234567)';
        }
        return '';
      }
      case 'location':
        return value.trim().length < 3 ? 'Please enter your delivery address' : '';
      default:
        return '';
    }
  };

  const handleFieldChange = (field: keyof CheckoutFormData, value: string) => {
    onUpdateForm(field, value);
    const fieldError = validateField(field, value);
    setFormErrors((prev) => ({ ...prev, [field]: fieldError }));
  };

  const handleNext = () => {
    const errors: Record<string, string> = {
      name: validateField('name', form.name),
      email: validateField('email', form.email),
      phone: validateField('phone', form.phone),
      location: validateField('location', form.location),
    };
    setFormErrors(errors);

    if (Object.values(errors).some(Boolean)) {
      toast.error('Please fill in all required fields correctly');
      return;
    }
    if (!preferredCourier.trim()) {
      toast.error('Please enter your preferred courier');
      return;
    }
    if (!selectedPaymentProvider) {
      toast.error('Please select a payment method');
      return;
    }
    onNext();
  };

  const displayProviders =
    filteredProviders.length > 0 || loadingFiltered
      ? filteredProviders
      : [...(paymentProviders?.automatic || []), ...(paymentProviders?.manual || [])];

  const isLoadingProviders = paymentProviders === null || loadingFiltered;

  return (
    <div className="space-y-6">
      <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1.5">Full Name *</label>
            <div className="relative">
              <User size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]" />
              <input
                type="text"
                name="name"
                value={form.name}
                onFocus={() => setFocusedField('name')}
                onBlur={() => setFocusedField(null)}
                onChange={(e) => handleFieldChange('name', e.target.value)}
                className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-[var(--border)] bg-[var(--background)]"
                placeholder="Your full name"
              />
            </div>
            {formErrors.name && <p className="text-red-500 text-xs mt-1">{formErrors.name}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1.5">Phone Number *</label>
            <div className="relative">
              <Phone size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]" />
              <input
                type="tel"
                name="phone"
                value={form.phone}
                onFocus={() => setFocusedField('phone')}
                onBlur={() => setFocusedField(null)}
                onChange={(e) => handleFieldChange('phone', e.target.value)}
                className={`w-full pl-10 pr-4 py-3 rounded-xl border-2 bg-[var(--background)] ${
                  focusedField === 'phone' ? 'border-[var(--primary)]' : 'border-[var(--border)]'
                }`}
                placeholder="+265 991 234 567"
              />
            </div>
            {formErrors.phone && <p className="text-red-500 text-xs mt-1">{formErrors.phone}</p>}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1.5">Email Address *</label>
          <div className="relative">
            <Mail size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]" />
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={(e) => handleFieldChange('email', e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-[var(--border)] bg-[var(--background)]"
              placeholder="you@example.com"
            />
          </div>
          {formErrors.email && <p className="text-red-500 text-xs mt-1">{formErrors.email}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1.5">Delivery Location *</label>
          <div className="relative">
            <MapPin size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]" />
            <input
              type="text"
              name="location"
              value={form.location}
              onChange={(e) => handleFieldChange('location', e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-[var(--border)] bg-[var(--background)]"
              placeholder="Blantyre / Lilongwe address"
            />
          </div>
          {formErrors.location && <p className="text-red-500 text-xs mt-1">{formErrors.location}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1.5 flex items-center gap-1">
            <MessageSquare size={16} /> Delivery Notes
          </label>
          <textarea
            rows={2}
            value={form.notes}
            onChange={(e) => onUpdateForm('notes', e.target.value)}
            className="w-full px-4 py-3 border-2 border-[var(--border)] bg-[var(--background)] rounded-xl resize-none"
          />
        </div>
      </div>

      <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] p-4 sm:p-6">
        <label className="block text-sm font-medium mb-1.5 flex items-center gap-2">
          <Truck size={18} className="text-[var(--primary)]" /> Preferred Courier *
        </label>
        <input
          type="text"
          value={preferredCourier}
          onChange={(e) => onPreferredCourierChange(e.target.value)}
          className="w-full px-4 py-3 border-2 border-[var(--border)] bg-[var(--background)] rounded-xl"
          placeholder="e.g., CTS Courier, Speed Courier, DHL"
        />
      </div>

      <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] p-4 sm:p-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold flex items-center gap-2">
            <CreditCard size={18} className="text-[var(--primary)]" /> Payment Method
          </h2>
          <span className="text-xs text-[var(--foreground-muted)]">
            {currency} · {customerCountry}
          </span>
        </div>

        {routeMessage && (
          <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-xl flex items-start gap-2 text-xs text-yellow-800">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <span>{routeMessage}</span>
          </div>
        )}

        {isLoadingProviders ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 size={24} className="animate-spin text-[var(--primary)]" />
            <span className="ml-2 text-[var(--foreground-muted)]">Loading payment methods...</span>
          </div>
        ) : (
          <div className="grid gap-3">
            {displayProviders.map((provider) => (
              <label
                key={provider.id}
                className={`flex items-center justify-between p-4 border-2 rounded-xl cursor-pointer ${
                  selectedPaymentProvider?.id === provider.id
                    ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                    : 'border-[var(--border)]'
                }`}
              >
                <div className="flex items-center gap-4">
                  <input
                    type="radio"
                    name="payment_method"
                    checked={selectedPaymentProvider?.id === provider.id}
                    onChange={() => onSelectPaymentProvider(provider)}
                    className="w-5 h-5 text-[var(--primary)]"
                  />
                  <div>
                    <p className="font-medium text-sm sm:text-base">{provider.name}</p>
                    <p className="text-xs text-[var(--foreground-muted)] capitalize">
                      {provider.category?.replace('_', ' ')}
                    </p>
                  </div>
                </div>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[var(--background-secondary)]">
                  {provider.type === 'automatic' ? 'Instant' : 'Manual'}
                </span>
              </label>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">{error}</div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          onClick={onPrev}
          className="flex-1 px-6 py-3 border-2 border-[var(--border)] rounded-xl font-medium"
        >
          Back to Cart
        </button>
        <button
          type="button"
          onClick={handleNext}
          disabled={isSubmitting}
          className="flex-[2] bg-[var(--primary)] text-white py-3 rounded-xl font-semibold disabled:opacity-50"
        >
          Review Order
        </button>
      </div>
    </div>
  );
}
