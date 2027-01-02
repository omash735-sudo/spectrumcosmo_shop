'use client';

import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  ImagePlus,
  Link2,
  MessageCircle,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';

type RequestType = 'anime' | 'fashion' | 'electronics' | 'other';
type ResearchMode = 'find_for_me' | 'already_found';
type PreferredChannel = 'whatsapp' | 'email';

interface RequestTypeOption {
  id: RequestType;
  title: string;
  subtitle: string;
}

interface UploadedRef {
  id: string;
  file: File;
  previewUrl: string;
}

const REQUEST_TYPES: RequestTypeOption[] = [
  {
    id: 'anime',
    title: 'Anime merchandise',
    subtitle: 'Figures, posters, jerseys, accessories & collectibles.',
  },
  {
    id: 'fashion',
    title: 'Fashion',
    subtitle: 'T-shirts, hoodies, streetwear, shoes, bags & accessories.',
  },
  {
    id: 'electronics',
    title: 'Electronics',
    subtitle: 'Gadgets, audio gear, devices & accessories.',
  },
  {
    id: 'other',
    title: 'Other products',
    subtitle: 'Anything else you want Spectrum Cosmo to source.',
  },
];

const CURRENCIES = ['MWK', 'RMB', 'USD', 'EUR', 'GBP'] as const;
const MAX_FILES = 4;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const fieldClass =
  'w-full rounded-xl border border-[var(--border)] bg-[var(--background-card)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder:text-[var(--foreground-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)] min-h-[44px]';

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `co-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function CustomOrdersPage() {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);

  // Step 1
  const [requestType, setRequestType] = useState<RequestType>('anime');

  // Step 2
  const [productName, setProductName] = useState('');
  const [description, setDescription] = useState('');
  const [variantNotes, setVariantNotes] = useState('');
  const [productUrl, setProductUrl] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [refs, setRefs] = useState<UploadedRef[]>([]);

  // Step 3
  const [researchMode, setResearchMode] = useState<ResearchMode>('find_for_me');
  const [supplierName, setSupplierName] = useState('');
  const [referencePrice, setReferencePrice] = useState('');
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>('MWK');
  const [listingNotes, setListingNotes] = useState('');

  // Step 4
  const [fullName, setFullName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('Lilongwe');
  const [preferredChannel, setPreferredChannel] = useState<PreferredChannel>('whatsapp');
  const [notes, setNotes] = useState('');

  // Honeypot & submission
  const [website, setWebsite] = useState('');
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const selectedTypeObj = useMemo(
    () => REQUEST_TYPES.find((t) => t.id === requestType) || REQUEST_TYPES[3],
    [requestType]
  );

  const handleFilesChange = (e: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    e.target.value = '';
    if (!incoming.length) return;

    setError('');
    const next: UploadedRef[] = [...refs];

    for (const file of incoming) {
      if (next.length >= MAX_FILES) {
        setError(`Maximum ${MAX_FILES} reference images per request.`);
        break;
      }
      if (!ALLOWED_MIME.has(file.type)) {
        setError('Only JPG, PNG, WebP, or GIF images are supported.');
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`"${file.name}" exceeds the 5 MB limit.`);
        continue;
      }
      next.push({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    setRefs(next);
  };

  const removeRef = (id: string) => {
    setRefs((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((r) => r.id !== id);
    });
  };

  const validateStep = (targetStep: 1 | 2 | 3 | 4 | 5): boolean => {
    setError('');
    if (targetStep > 1 && !requestType) {
      setError('Choose a request type to continue.');
      return false;
    }
    if (targetStep > 2) {
      if (!productName.trim() || !description.trim()) {
        setError('Please enter a product name and description.');
        return false;
      }
      if (quantity < 1 || quantity > 1000) {
        setError('Quantity must be between 1 and 1,000.');
        return false;
      }
    }
    if (targetStep > 4) {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return false;
      }
      if (!whatsapp.trim() && !email.trim()) {
        setError('Provide at least one contact method: WhatsApp number or email address.');
        return false;
      }
      if (!location.trim()) {
        setError('Please enter your city or delivery location.');
        return false;
      }
    }
    return true;
  };

  const goToStep = (nextStep: 1 | 2 | 3 | 4 | 5) => {
    if (nextStep <= step || validateStep(nextStep)) {
      setStep(nextStep);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!validateStep(5)) return;

    setSubmitting(true);
    setError('');

    try {
      const formData = new FormData();
      formData.set('request_type', requestType);
      formData.set('product_name', productName.trim());
      formData.set('description', description.trim());
      formData.set('variant_notes', variantNotes.trim());
      formData.set('product_url', productUrl.trim());
      formData.set('quantity', String(quantity));
      formData.set('research_mode', researchMode);
      formData.set('supplier_name', supplierName.trim());
      formData.set('reference_price', referencePrice.trim());
      formData.set('currency', currency);
      formData.set('listing_notes', listingNotes.trim());
      formData.set('full_name', fullName.trim());
      formData.set('whatsapp', whatsapp.trim());
      formData.set('email', email.trim());
      formData.set('location', location.trim());
      formData.set('preferred_channel', preferredChannel);
      formData.set('notes', notes.trim());
      formData.set('website', website); // honeypot

      for (const ref of refs) {
        formData.append('images', ref.file, ref.file.name);
      }

      const res = await fetch(`${API_BASE}/api/custom-orders`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKeyRef.current },
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not submit request. Please try again.');
        return;
      }

      const reference =
        data.reference ||
        data.request_reference ||
        `SC-CO-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
      setSubmittedRef(reference);
    } catch {
      setError('Network problem. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedRef) {
    const brief = [
      'New Custom Order Request',
      `Reference: ${submittedRef}`,
      `Customer: ${fullName.trim()}`,
      `Product: ${productName.trim()}`,
      `Category: ${selectedTypeObj.title}`,
      `Quantity: ${quantity}`,
      `Research: ${researchMode === 'already_found' ? 'Customer found listing' : 'Find it for me'}`,
      researchMode === 'already_found' && referencePrice
        ? `Reference price: ${currency} ${referencePrice}`
        : null,
      `Location: ${location.trim()}`,
      whatsapp.trim() ? `WhatsApp: ${whatsapp.trim()}` : null,
      email.trim() ? `Email: ${email.trim()}` : null,
      `Preferred contact: ${preferredChannel}`,
    ]
      .filter(Boolean)
      .join('\n');

    const waHref = `https://wa.me/265893160202?text=${encodeURIComponent(brief)}`;

    return (
      <div className="max-w-xl mx-auto px-4 py-14 text-center font-sans space-y-4">
        <CheckCircle className="mx-auto text-[var(--primary)]" size={48} />
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
          Reference: <span className="font-mono text-[var(--foreground)]">{submittedRef}</span>
        </p>
        <h1 className="text-2xl font-bold text-[var(--foreground)]">Custom order request received</h1>
        <p className="text-sm text-[var(--foreground-muted)]">
          Submitting a request does not lock a final price. We will review sourcing, availability,
          and quotation details and reach out via{' '}
          <strong className="text-[var(--foreground)]">{preferredChannel}</strong>.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-3">
          <a
            href={waHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
          >
            <MessageCircle size={16} /> Share brief on WhatsApp
          </a>
          <Link
            href="/products"
            className="inline-flex min-h-[44px] items-center rounded-full border border-[var(--border)] px-5 text-sm font-semibold text-[var(--foreground)]"
          >
            Keep shopping
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-6 py-8 sm:py-12 font-sans space-y-6">
      <header className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-7 space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">
          <Sparkles size={14} /> Find it. Send it. We&apos;ll source it.
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[var(--foreground)]">Custom Orders</h1>
        <p className="text-sm text-[var(--foreground-muted)]">
          Request items outside our standard catalog. Quotations are reviewed before any order is
          confirmed.
        </p>

        {/* Stepper */}
        <div className="flex items-center gap-1.5 pt-3">
          {([1, 2, 3, 4, 5] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => goToStep(s)}
              className={`h-2 flex-1 rounded-full transition ${
                s === step
                  ? 'bg-[var(--primary)]'
                  : s < step
                  ? 'bg-[var(--primary)]/45'
                  : 'bg-[var(--border)]'
              }`}
              aria-label={`Go to step ${s}`}
            />
          ))}
        </div>
      </header>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-5 sm:p-7 space-y-5"
      >
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--foreground)]">
              Step 1: What are you looking for?
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {REQUEST_TYPES.map((opt) => {
                const active = requestType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setRequestType(opt.id);
                      setError('');
                      setStep(2);
                    }}
                    className={`text-left rounded-2xl border p-4 transition min-h-[44px] ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                        : 'border-[var(--border)] bg-[var(--background-secondary)] hover:border-[var(--primary)]/60'
                    }`}
                  >
                    <p className="font-bold text-sm text-[var(--foreground)]">{opt.title}</p>
                    <p className="text-xs text-[var(--foreground-muted)] mt-1">{opt.subtitle}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--foreground)]">Step 2: Product details</h2>
            <div>
              <label htmlFor="co-name" className="block text-sm font-medium mb-1">
                Product name
              </label>
              <input
                id="co-name"
                className={fieldClass}
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. Spider-Man Collectible Figure"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="co-variant" className="block text-sm font-medium mb-1">
                  Colour, size, model, or variation
                </label>
                <input
                  id="co-variant"
                  className={fieldClass}
                  value={variantNotes}
                  onChange={(e) => setVariantNotes(e.target.value)}
                  placeholder="e.g. Red/black, XL, A3"
                />
              </div>
              <div>
                <label htmlFor="co-qty" className="block text-sm font-medium mb-1">
                  Quantity
                </label>
                <input
                  id="co-qty"
                  type="number"
                  min={1}
                  max={1000}
                  className={fieldClass}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value) || 1)}
                />
              </div>
            </div>

            <div>
              <label htmlFor="co-url" className="block text-sm font-medium mb-1">
                Product link (optional)
              </label>
              <div className="relative">
                <Link2
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--foreground-muted)]"
                />
                <input
                  id="co-url"
                  type="url"
                  className={`${fieldClass} pl-10`}
                  value={productUrl}
                  onChange={(e) => setProductUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div>
              <label htmlFor="co-desc" className="block text-sm font-medium mb-1">
                Description &amp; specifications
              </label>
              <textarea
                id="co-desc"
                rows={4}
                maxLength={2000}
                className={fieldClass}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the design, materials, or references."
                required
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="co-images"
                className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--background-secondary)] px-4 py-3 text-sm font-medium text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                <ImagePlus size={18} className="text-[var(--primary)]" />
                Upload reference images ({refs.length}/{MAX_FILES}, max 5 MB each)
              </label>
              <input
                id="co-images"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                onChange={handleFilesChange}
                className="sr-only"
              />
              {refs.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                  {refs.map((r) => (
                    <div
                      key={r.id}
                      className="relative rounded-xl border border-[var(--border)] overflow-hidden bg-[var(--background-secondary)]"
                    >
                      <img
                        src={r.previewUrl}
                        alt={r.file.name}
                        className="h-24 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeRef(r.id)}
                        aria-label={`Remove ${r.file.name}`}
                        className="absolute top-1.5 right-1.5 rounded-lg bg-black/70 p-1.5 text-white hover:bg-black"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--foreground)]">
              Step 3: Have you already researched the product?
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setResearchMode('find_for_me')}
                className={`text-left rounded-2xl border p-4 min-h-[44px] ${
                  researchMode === 'find_for_me'
                    ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                    : 'border-[var(--border)] bg-[var(--background-secondary)]'
                }`}
              >
                <p className="font-bold text-sm">Find it for me (Recommended)</p>
                <p className="text-xs text-[var(--foreground-muted)] mt-1">
                  Spectrum Cosmo handles sourcing and supplier research.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setResearchMode('already_found')}
                className={`text-left rounded-2xl border p-4 min-h-[44px] ${
                  researchMode === 'already_found'
                    ? 'border-[var(--primary)] bg-[var(--primary)]/10'
                    : 'border-[var(--border)] bg-[var(--background-secondary)]'
                }`}
              >
                <p className="font-bold text-sm">I&apos;ve already found it</p>
                <p className="text-xs text-[var(--foreground-muted)] mt-1">
                  Share a reference price and supplier for assessment.
                </p>
              </button>
            </div>

            {researchMode === 'already_found' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <label htmlFor="co-curr" className="block text-sm font-medium mb-1">
                    Currency
                  </label>
                  <select
                    id="co-curr"
                    className={fieldClass}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as (typeof CURRENCIES)[number])}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="co-price" className="block text-sm font-medium mb-1">
                    Reference price
                  </label>
                  <input
                    id="co-price"
                    type="text"
                    inputMode="decimal"
                    className={fieldClass}
                    value={referencePrice}
                    onChange={(e) => setReferencePrice(e.target.value)}
                    placeholder="e.g. 120"
                  />
                </div>
                <div>
                  <label htmlFor="co-supplier" className="block text-sm font-medium mb-1">
                    Supplier / platform
                  </label>
                  <input
                    id="co-supplier"
                    className={fieldClass}
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="co-listing-notes" className="block text-sm font-medium mb-1">
                    Listing notes
                  </label>
                  <input
                    id="co-listing-notes"
                    className={fieldClass}
                    value={listingNotes}
                    onChange={(e) => setListingNotes(e.target.value)}
                    placeholder="Treated as a reference estimate—final quote includes shipping & FX."
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--foreground)]">
              Step 4: Contact &amp; delivery location
            </h2>
            <div>
              <label htmlFor="co-fullname" className="block text-sm font-medium mb-1">
                Full name
              </label>
              <input
                id="co-fullname"
                className={fieldClass}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="co-wa" className="block text-sm font-medium mb-1">
                  WhatsApp number
                </label>
                <input
                  id="co-wa"
                  type="tel"
                  className={fieldClass}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  autoComplete="tel"
                  placeholder="e.g. +265 99X XXX XXX"
                />
              </div>
              <div>
                <label htmlFor="co-email" className="block text-sm font-medium mb-1">
                  Email (optional if WhatsApp provided)
                </label>
                <input
                  id="co-email"
                  type="email"
                  className={fieldClass}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="co-loc" className="block text-sm font-medium mb-1">
                  City or location
                </label>
                <input
                  id="co-loc"
                  className={fieldClass}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Lilongwe / Blantyre"
                  required
                />
              </div>
              <div>
                <label htmlFor="co-channel" className="block text-sm font-medium mb-1">
                  Preferred contact channel
                </label>
                <select
                  id="co-channel"
                  className={fieldClass}
                  value={preferredChannel}
                  onChange={(e) => setPreferredChannel(e.target.value as PreferredChannel)}
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="co-notes" className="block text-sm font-medium mb-1">
                Additional instructions
              </label>
              <textarea
                id="co-notes"
                rows={3}
                className={fieldClass}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-[var(--foreground)]">Step 5: Review &amp; submit</h2>
            <dl className="rounded-xl border border-[var(--border)] bg-[var(--background-secondary)] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-[var(--foreground-muted)]">Type</dt>
                <dd className="font-semibold">{selectedTypeObj.title}</dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--foreground-muted)]">Product &amp; Qty</dt>
                <dd className="font-semibold">
                  {productName || '—'} × {quantity}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--foreground-muted)]">Research</dt>
                <dd className="font-semibold">
                  {researchMode === 'already_found'
                    ? `Found (${currency} ${referencePrice || 'n/a'})`
                    : 'Find it for me'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[var(--foreground-muted)]">Contact</dt>
                <dd className="font-semibold">
                  {fullName || '—'} · {preferredChannel}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-[var(--foreground-muted)]">Reference images</dt>
                <dd className="font-semibold">{refs.length} attached</dd>
              </div>
            </dl>
            <p className="text-xs text-[var(--foreground-muted)]">
              Submitting creates a sourcing request for review—no automatic price is locked until a
              quotation is confirmed.
            </p>
          </div>
        )}

        {/* Honeypot */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-3 pt-2">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4 | 5) : s))}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)]"
            >
              <ArrowLeft size={16} /> Back
            </button>
          ) : (
            <span />
          )}

          {step < 5 ? (
            <button
              type="button"
              onClick={() => goToStep((step + 1) as 2 | 3 | 4 | 5)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
            >
              Continue <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[var(--primary)] px-6 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              <Send size={16} />
              {submitting ? 'Sending…' : 'Submit Custom Order Request'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
