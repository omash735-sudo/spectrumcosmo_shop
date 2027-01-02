'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Check,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  Loader2,
  Package,
  RefreshCw,
  Send,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { orderService } from '@/lib/services/orderService';
import { OrderStatus, PaymentStatus } from '@/lib/types/order';

interface PaymentStatusResponse {
  order: {
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    paymentMethod: string | null;
    totalAmount: number;
    currency: string;
    txRef: string | null;
    paidAt: string | null;
    expiresAt: string | null;
  };
  latestAttempt: {
    id: string;
    txRef: string;
    provider: string;
    flow: string | null;
    paymentKind: string | null;
    amount: number;
    currency: string;
    status: string;
    providerReference: string | null;
    tan: string | null;
    checkoutUrl: string | null;
    verifiedAt: string | null;
    createdAt: string;
    updatedAt: string;
  } | null;
  isTerminal: boolean;
}

type ManualPaymentData = {
  order: {
    id: string;
    customer_name: string;
    customer_email?: string;
    customer_phone?: string;
    total_amount: number;
    subtotal: number;
    shipping_cost: number;
    discount_amount: number;
    payment_status: PaymentStatus;
    payment_method: string;
    status: OrderStatus;
    promo_code: string | null;
    promo_discount: number | null;
    referral_code: string | null;
    created_at: string;
    expires_at: string;
    delivery_quote_status?: 'pending' | 'quoted' | 'paid' | null;
    quoted_delivery_fee?: number | null;
    currency: string;
    display_amount: number;
    receiving_currency: string;
    receiving_amount: number;
  };
  provider: {
    name: string;
    type: string;
    category: string;
    account_name: string;
    account_number: string;
    branch: string;
    instructions: string;
    logo_url?: string;
  } | null;
  existing_proof: string | null;
  existing_note: string | null;
  existing_transaction_ref: string | null;
  items: Array<{
    id: string;
    product_name: string;
    quantity: number;
    unit_price: number;
    total_price: number;
    image_url: string;
  }>;
};

interface PendingPaymentHandoff {
  orderId?: string;
  tx_ref?: string;
  rail?: string;
  provider?: string;
}

const AUTO_PROVIDERS = new Set(['paychangu', 'onekhusa']);
const PENDING_PAYMENT_KEY = 'spectrumcosmo_pending_payment';
const CLOUDINARY_CLOUD_NAME =
  process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'dfsvnaslv';
const CLOUDINARY_UPLOAD_PRESET =
  process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || 'spectrumcosmo_unsigned_upload';
const MAX_FILE_SIZE = 5 * 1024 * 1024;

function normalizeAutoProvider(raw: string | null | undefined): 'paychangu' | 'onekhusa' {
  const value = (raw || '').trim().toLowerCase();
  return value === 'onekhusa' ? 'onekhusa' : 'paychangu';
}

function readPendingPaymentFallback(): PendingPaymentHandoff {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(PENDING_PAYMENT_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function clearPendingPaymentFallback() {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(PENDING_PAYMENT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export default function PaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [fallbackHandoff] = useState<PendingPaymentHandoff>(() => readPendingPaymentFallback());

  const urlOrderId = (searchParams.get('orderId') || '').trim();
  const urlTxRef = (searchParams.get('tx_ref') || searchParams.get('txRef') || '').trim();
  const urlRail = (searchParams.get('rail') || '').trim().toLowerCase();
  const urlProvider = (searchParams.get('provider') || '').trim().toLowerCase();

  // Explicit URL params always take precedence over stale sessionStorage handoffs.
  const orderId = urlOrderId || (urlTxRef ? '' : (fallbackHandoff.orderId || '').trim());
  const txRef = urlTxRef || (urlOrderId ? '' : (fallbackHandoff.tx_ref || '').trim());
  const railParam = urlRail || (fallbackHandoff.rail || '').trim().toLowerCase();
  const providerParam = urlProvider || (fallbackHandoff.provider || '').trim().toLowerCase();

  // Automated gateway state
  const [statusData, setStatusData] = useState<PaymentStatusResponse | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const checkoutUrlRef = useRef<string | null>(null);
  checkoutUrlRef.current = checkoutUrl;
  const [isInitiating, setIsInitiating] = useState(false);
  const [hasAutoRedirected, setHasAutoRedirected] = useState(false);

  // Manual payment state
  const [manualData, setManualData] = useState<ManualPaymentData | null>(null);
  const [loadingManual, setLoadingManual] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [transactionRef, setTransactionRef] = useState('');
  const [note, setNote] = useState('');
  const [confirmRemoveProof, setConfirmRemoveProof] = useState(false);
  const [cancellingProof, setCancellingProof] = useState(false);
  const [showOrderItems, setShowOrderItems] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState('');

  const [error, setError] = useState<string | null>(null);

  const queryKey = useMemo(() => {
    if (orderId) return `orderId=${encodeURIComponent(orderId)}`;
    if (txRef) return `tx_ref=${encodeURIComponent(txRef)}`;
    return '';
  }, [orderId, txRef]);

  const activeProvider: 'paychangu' | 'onekhusa' = normalizeAutoProvider(
    statusData?.latestAttempt?.provider ||
      providerParam ||
      manualData?.order?.payment_method
  );

  const isAutomatedMode = useMemo(() => {
    if (railParam === 'automated') return true;
    if (railParam === 'manual') return false;
    if (AUTO_PROVIDERS.has(providerParam)) return true;
    if (
      statusData?.latestAttempt?.provider &&
      AUTO_PROVIDERS.has(statusData.latestAttempt.provider.toLowerCase())
    ) {
      return true;
    }
    if (
      manualData?.order?.payment_method &&
      AUTO_PROVIDERS.has(manualData.order.payment_method.toLowerCase())
    ) {
      return true;
    }
    return false;
  }, [
    railParam,
    providerParam,
    statusData?.latestAttempt?.provider,
    manualData?.order?.payment_method,
  ]);

  const refreshManualData = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/payment`, {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data: ManualPaymentData = await res.json();
      setManualData(data);
    } catch (err) {
      console.error('Failed to refresh manual payment data:', err);
    }
  }, [orderId]);

  useEffect(() => {
    if (!orderId) {
      setLoadingManual(false);
      return;
    }

    let cancelled = false;
    const loadManual = async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/payment`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data: ManualPaymentData = await res.json();
        if (!cancelled) setManualData(data);
      } catch {
        // Automated-only orders may not expose manual instructions.
      } finally {
        if (!cancelled) setLoadingManual(false);
      }
    };
    loadManual();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  useEffect(() => {
    if (!queryKey) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const startedAt = Date.now();
    const maxPollMs = 20 * 60 * 1000;

    const poll = async () => {
      try {
        const res = await fetch(`/api/payments/status?${queryKey}`, {
          cache: 'no-store',
        });
        const data: PaymentStatusResponse = await res.json();

        if (cancelled) return;
        if (res.ok) {
          setStatusData(data);
          setError(null);
          const attemptUrl = data?.latestAttempt?.checkoutUrl;
          if (attemptUrl && !checkoutUrlRef.current) {
            setCheckoutUrl(attemptUrl);
          }
          if (data.order?.paymentStatus === 'paid' || data.isTerminal) {
            clearPendingPaymentFallback();
          }
          if (data.order?.paymentStatus === 'paid') {
            refreshManualData();
          }
          if (!data.isTerminal && Date.now() - startedAt < maxPollMs) {
            timer = setTimeout(poll, 4000);
          }
        } else if (isAutomatedMode) {
          setError((data as { error?: string })?.error || 'Could not load payment status');
        }
      } catch {
        if (!cancelled && isAutomatedMode) {
          timer = setTimeout(poll, 5000);
        }
      }
    };

    poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [queryKey, isAutomatedMode, refreshManualData]);

  useEffect(() => {
    const expiresAt = manualData?.order?.expires_at;
    if (!expiresAt) return;

    const updateTimer = () => {
      const diff = new Date(expiresAt).getTime() - Date.now();
      if (diff <= 0) {
        setTimeRemaining('Expired');
        return;
      }
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      if (hours > 24) {
        setTimeRemaining(`${Math.floor(hours / 24)}d ${hours % 24}h remaining`);
      } else if (hours > 0) {
        setTimeRemaining(`${hours}h ${minutes}m ${seconds}s remaining`);
      } else {
        setTimeRemaining(`${minutes}m ${seconds}s remaining`);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [manualData?.order?.expires_at]);

  useEffect(() => {
    return () => {
      if (proofPreview) URL.revokeObjectURL(proofPreview);
    };
  }, [proofPreview]);

  const initiatePayment = async (providerOverride?: 'paychangu' | 'onekhusa') => {
    if (!orderId) {
      setError('Missing orderId in URL. Return to /checkout and create an order first.');
      return;
    }

    const provider = providerOverride || activeProvider;
    setIsInitiating(true);
    setError(null);

    try {
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId,
          txRef: txRef || statusData?.order?.txRef || undefined,
          provider,
          paymentKind: 'full',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Failed to initiate payment');
        return;
      }

      if (data.checkoutUrl) {
        setCheckoutUrl(data.checkoutUrl);
      }

      if (queryKey) {
        const statusRes = await fetch(`/api/payments/status?${queryKey}`, {
          cache: 'no-store',
        });
        if (statusRes.ok) {
          setStatusData(await statusRes.json());
        }
      }
    } catch {
      setError('Network error while contacting payment gateway');
    } finally {
      setIsInitiating(false);
    }
  };

  useEffect(() => {
    const attemptProvider = (
      statusData?.latestAttempt?.provider ||
      providerParam ||
      ''
    ).toLowerCase();
    if (
      isAutomatedMode &&
      checkoutUrl &&
      attemptProvider === 'paychangu' &&
      !statusData?.isTerminal &&
      !hasAutoRedirected
    ) {
      setHasAutoRedirected(true);
      window.location.assign(checkoutUrl);
    }
  }, [isAutomatedMode, checkoutUrl, statusData, providerParam, hasAutoRedirected]);

  const handleFile = (file: File) => {
    if (file.size > MAX_FILE_SIZE) {
      toast.error('File size must be less than 5MB');
      return;
    }
    const allowed = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      toast.error('Only JPG, PNG, and WEBP files are allowed');
      return;
    }
    if (proofPreview) URL.revokeObjectURL(proofPreview);
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
    setError(null);
  };

  const removeFile = () => {
    setProofFile(null);
    if (proofPreview) {
      URL.revokeObjectURL(proofPreview);
      setProofPreview(null);
    }
  };

  const uploadProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofFile || !orderId) {
      toast.error('Please select a file');
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append('file', proofFile);
      formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

      const uploadRes = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
        { method: 'POST', body: formData }
      );
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok || !uploadData.secure_url) {
        throw new Error(uploadData?.error?.message || 'Receipt upload failed');
      }

      await orderService.uploadPaymentProof(orderId, uploadData.secure_url, note, transactionRef);
      clearPendingPaymentFallback();
      toast.success('Payment proof submitted for review.');
      removeFile();
      setTransactionRef('');
      setNote('');
      await refreshManualData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveProof = async () => {
    if (!orderId) return;
    setCancellingProof(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/payment-cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!res.ok) throw new Error('Failed to remove payment proof');
      setConfirmRemoveProof(false);
      toast.success('Proof removed. You can upload a new one.');
      await refreshManualData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not remove proof');
    } finally {
      setCancellingProof(false);
    }
  };

  const handleRetryQuotePayment = async () => {
    if (!orderId) return;
    setRetryingPayment(true);
    try {
      const res = await fetch(`/api/payments/retry/${encodeURIComponent(orderId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: manualData?.order.customer_phone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Retry failed');
      toast.success('Payment request sent to your phone.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Could not retry payment');
    } finally {
      setRetryingPayment(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else if (typeof document !== 'undefined') {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'absolute';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopied(text);
      toast.success('Copied');
      setTimeout(() => setCopied(null), 2000);
    } catch {
      toast.error('Could not copy automatically');
    }
  };

  if (!queryKey) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
          Missing <code>orderId</code> or <code>tx_ref</code>.{' '}
          <Link href="/checkout" className="font-semibold underline">
            Return to checkout
          </Link>
          .
        </div>
      </div>
    );
  }

  if (loadingManual && !statusData && isAutomatedMode) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 flex items-center justify-center gap-3 text-sm text-[var(--foreground-muted)]">
        <Loader2 className="animate-spin" size={18} />
        <span>Checking payment status…</span>
      </div>
    );
  }

  const paymentStatus = String(
    statusData?.order?.paymentStatus || manualData?.order?.payment_status || 'pending'
  ).toLowerCase();
  const attempt = statusData?.latestAttempt;
  const orderNumber =
    statusData?.order?.orderNumber || (orderId ? `#${orderId.slice(-8)}` : 'Order');
  const displayCurrency =
    statusData?.order?.currency || manualData?.order?.currency || 'MWK';
  const displayAmount =
    statusData?.order?.totalAmount ?? manualData?.order?.total_amount ?? 0;

  const manualOrder = manualData?.order;
  const isPaid = paymentStatus === 'paid';
  const isAwaiting = paymentStatus === 'awaiting_verification';
  const isCancelled = (statusData?.order?.status || manualOrder?.status) === 'cancelled';
  const isQuoteOrder = manualOrder?.delivery_quote_status === 'quoted';
  const isExpired = timeRemaining === 'Expired';
  const canUploadManual =
    !isAutomatedMode &&
    Boolean(manualOrder) &&
    !isPaid &&
    !isAwaiting &&
    !isCancelled &&
    !isQuoteOrder &&
    !isExpired;

  return (
    <div className="min-h-screen bg-[var(--background)] py-8 sm:py-12 px-4 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--background-card)] p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--foreground-muted)]">
                SpectrumCosmo · {isAutomatedMode ? 'Instant Gateway Rail' : 'Manual Proof Rail'}
              </p>
              <h1 className="mt-1 text-2xl font-bold text-[var(--foreground)]">
                {isQuoteOrder ? 'Complete Delivery Payment' : 'Complete Your Payment'}
              </h1>
              <p className="mt-1 text-xs text-[var(--foreground-muted)]">
                Order {orderNumber} · {displayCurrency} {displayAmount.toLocaleString()}
              </p>
            </div>
            <span className="rounded-full border border-[var(--border)] bg-[var(--background-secondary)] px-3 py-1 text-xs font-semibold uppercase text-[var(--foreground)]">
              {paymentStatus}
            </span>
          </div>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isPaid && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              <CheckCircle size={18} className="shrink-0" />
              <span>Payment confirmed. Your order is settled.</span>
            </div>
          )}

          {paymentStatus === 'reversed' && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle size={18} className="shrink-0" />
              <span>This payment was reversed. Contact support before placing another order.</span>
            </div>
          )}

          {isAutomatedMode && !isPaid && !isCancelled && (
            <div className="mt-5 space-y-4">
              {attempt?.flow === 'direct_push' && attempt.tan && !statusData?.isTerminal && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
                  <p className="font-semibold">Approve the prompt on your phone</p>
                  <p className="mt-1">
                    Temporary Account Number (TAN):{' '}
                    <code className="rounded bg-white px-2 py-0.5 font-mono font-bold">
                      {attempt.tan}
                    </code>
                  </p>
                  <p className="mt-2 text-xs text-blue-800">
                    Checking settlement automatically every few seconds…
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                {checkoutUrl && (
                  <a
                    href={checkoutUrl}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--primary-hover)]"
                  >
                    Continue to {activeProvider === 'onekhusa' ? 'OneKhusa' : 'PayChangu'}
                    <ExternalLink size={15} />
                  </a>
                )}

                {!checkoutUrl && (
                  <button
                    type="button"
                    disabled={isInitiating}
                    onClick={() => initiatePayment(activeProvider)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
                  >
                    {isInitiating ? (
                      <Loader2 className="animate-spin" size={16} />
                    ) : (
                      <RefreshCw size={16} />
                    )}
                    {isInitiating
                      ? `Starting ${activeProvider === 'onekhusa' ? 'OneKhusa' : 'PayChangu'}…`
                      : `Pay with ${activeProvider === 'onekhusa' ? 'OneKhusa' : 'PayChangu'}`}
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => router.push('/account/orders')}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background-secondary)]"
            >
              View Orders
            </button>
            <Link
              href="/checkout"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border)] px-4 py-2.5 text-sm font-medium text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
            >
              Back to Checkout
            </Link>
          </div>
        </div>

        {!isAutomatedMode && manualOrder && (
          <div className="space-y-6">
            {manualOrder.expires_at && !isPaid && !isCancelled && (
              <div
                className={`rounded-xl border p-4 flex items-center gap-3 ${
                  isExpired
                    ? 'border-red-200 bg-red-50 text-red-900'
                    : 'border-[var(--border)] bg-[var(--background-card)] text-[var(--foreground)]'
                }`}
              >
                <Timer size={18} className="shrink-0 text-[var(--primary)]" />
                <div className="text-sm">
                  <p className="font-medium">Payment Deadline</p>
                  <p className="text-xs text-[var(--foreground-muted)]">{timeRemaining}</p>
                </div>
              </div>
            )}

            {isQuoteOrder && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background-card)] p-5 space-y-3">
                <div className="flex items-center gap-2 font-semibold text-[var(--foreground)]">
                  <Send size={18} className="text-[var(--primary)]" />
                  <span>
                    Delivery Quote: {displayCurrency}{' '}
                    {(manualOrder.quoted_delivery_fee || 0).toLocaleString()}
                  </span>
                </div>
                {manualOrder.payment_status === 'pending_products' && (
                  <button
                    type="button"
                    disabled={retryingPayment}
                    onClick={handleRetryQuotePayment}
                    className="inline-flex items-center gap-2 rounded-xl bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-white"
                  >
                    {retryingPayment && <Loader2 size={15} className="animate-spin" />}
                    Pay Delivery Fee via Mobile Money
                  </button>
                )}
              </div>
            )}

            {manualData.items?.length > 0 && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background-card)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowOrderItems((v) => !v)}
                  className="w-full px-5 py-3.5 flex items-center justify-between bg-[var(--background-secondary)] text-sm font-semibold"
                >
                  <span className="flex items-center gap-2">
                    <Package size={16} className="text-[var(--primary)]" />
                    Order Items ({manualData.items.length})
                  </span>
                  {showOrderItems ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {showOrderItems && (
                  <div className="divide-y divide-[var(--border)] px-5 py-2">
                    {manualData.items.map((item) => (
                      <div key={item.id} className="py-3 flex items-center gap-3 text-sm">
                        {item.image_url && (
                          <Image
                            src={item.image_url}
                            alt={item.product_name}
                            width={44}
                            height={44}
                            className="h-11 w-11 rounded-lg object-cover"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{item.product_name}</p>
                          <p className="text-xs text-[var(--foreground-muted)]">
                            Qty: {item.quantity}
                          </p>
                        </div>
                        <span className="font-semibold">
                          {displayCurrency} {item.total_price.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {manualData.provider && !isPaid && !isQuoteOrder && (
              <div className="rounded-xl border border-[var(--border)] bg-[var(--background-card)] p-5 space-y-3">
                <div className="flex items-center gap-2 font-semibold">
                  <Banknote size={18} className="text-[var(--primary)]" />
                  <span>{manualData.provider.name}</span>
                </div>
                {manualData.provider.account_number && (
                  <div className="flex items-center justify-between rounded-lg bg-[var(--background-secondary)] p-3">
                    <code className="font-mono font-bold">
                      {manualData.provider.account_number}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(manualData.provider!.account_number)}
                      className="p-1.5 rounded-lg hover:bg-[var(--background)]"
                    >
                      {copied === manualData.provider.account_number ? (
                        <Check size={15} className="text-green-600" />
                      ) : (
                        <Copy size={15} />
                      )}
                    </button>
                  </div>
                )}
                {manualData.provider.account_name && (
                  <p className="text-xs text-[var(--foreground-muted)]">
                    Account Name: <strong>{manualData.provider.account_name}</strong>
                  </p>
                )}
                {manualData.provider.instructions && (
                  <p className="text-xs text-[var(--foreground-muted)] whitespace-pre-line">
                    {manualData.provider.instructions}
                  </p>
                )}
              </div>
            )}

            {manualData.existing_proof && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-3 text-sm text-emerald-950">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <CheckCircle size={16} /> Payment Proof Submitted
                  </span>
                  <a
                    href={manualData.existing_proof}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs underline"
                  >
                    <Eye size={13} /> View Proof
                  </a>
                </div>
                {manualData.existing_transaction_ref && (
                  <p className="text-xs">Ref: {manualData.existing_transaction_ref}</p>
                )}
                {manualData.existing_note && (
                  <p className="text-xs">Note: {manualData.existing_note}</p>
                )}
                {!isPaid && !confirmRemoveProof && (
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveProof(true)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline"
                  >
                    <Trash2 size={13} /> Remove Proof
                  </button>
                )}
                {!isPaid && confirmRemoveProof && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <button
                      type="button"
                      disabled={cancellingProof}
                      onClick={handleRemoveProof}
                      className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white disabled:opacity-50"
                    >
                      {cancellingProof ? 'Removing…' : 'Confirm Remove'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveProof(false)}
                      className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-neutral-800"
                    >
                      Keep
                    </button>
                  </div>
                )}
              </div>
            )}

            {canUploadManual && (
              <form
                onSubmit={uploadProof}
                className="rounded-xl border border-[var(--border)] bg-[var(--background-card)] p-5 space-y-4"
              >
                <h2 className="font-semibold text-[var(--foreground)]">Upload Payment Receipt</h2>

                {!proofFile ? (
                  <div
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragActive(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleFile(f);
                    }}
                    onClick={() => document.getElementById('manual-proof-input')?.click()}
                    className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition ${
                      dragActive
                        ? 'border-[var(--primary)] bg-[var(--primary)]/5'
                        : 'border-[var(--border)] hover:border-[var(--primary)]'
                    }`}
                  >
                    <Upload className="mx-auto mb-2 text-[var(--foreground-muted)]" size={22} />
                    <p className="text-sm font-medium text-[var(--foreground)]">
                      Drop receipt image here or click to browse
                    </p>
                    <p className="text-xs text-[var(--foreground-muted)] mt-1">
                      JPG, PNG, or WEBP up to 5MB
                    </p>
                    <input
                      id="manual-proof-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFile(f);
                      }}
                    />
                  </div>
                ) : (
                  <div className="relative rounded-xl border border-[var(--border)] p-3 flex items-center gap-3">
                    {proofPreview && (
                      <Image
                        src={proofPreview}
                        alt="Receipt preview"
                        width={64}
                        height={64}
                        className="h-16 w-16 rounded-lg object-cover shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 text-sm">
                      <p className="font-medium truncate">{proofFile.name}</p>
                      <p className="text-xs text-[var(--foreground-muted)]">
                        {(proofFile.size / 1024).toFixed(0)} KB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={removeFile}
                      aria-label="Remove selected receipt"
                      className="p-1.5 rounded-lg hover:bg-[var(--background-secondary)]"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="Transaction / Mobile Money Ref"
                    className="rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional note for admin"
                    className="rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!proofFile || uploading}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-50"
                >
                  {uploading && <Loader2 size={16} className="animate-spin" />}
                  {uploading ? 'Uploading Receipt…' : 'Submit Payment Proof'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
