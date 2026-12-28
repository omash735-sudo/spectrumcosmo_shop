'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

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

function PaymentHandoffContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const orderId = (searchParams.get('orderId') || '').trim();
  const txRef = (searchParams.get('tx_ref') || searchParams.get('txRef') || '').trim();
  const providerParam = (searchParams.get('provider') || 'paychangu').trim().toLowerCase();

  const [statusData, setStatusData] = useState<PaymentStatusResponse | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isInitiating, setIsInitiating] = useState(false);
  const [hasAutoRedirected, setHasAutoRedirected] = useState(false);

  const queryKey = useMemo(() => {
    if (orderId) return `orderId=${encodeURIComponent(orderId)}`;
    if (txRef) return `tx_ref=${encodeURIComponent(txRef)}`;
    return '';
  }, [orderId, txRef]);

  // 1. Poll /api/payments/status with no-store semantics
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
        const data = await res.json();

        if (!res.ok) {
          if (!cancelled) setError(data?.error || 'Could not load payment status');
          return;
        }

        if (cancelled) return;
        setStatusData(data);
        setError(null);

        const attemptUrl = data?.latestAttempt?.checkoutUrl;
        if (attemptUrl && !checkoutUrl) {
          setCheckoutUrl(attemptUrl);
        }

        const elapsed = Date.now() - startedAt;
        if (!data.isTerminal && elapsed < maxPollMs) {
          timer = setTimeout(poll, 4000);
        }
      } catch {
        if (!cancelled) {
          timer = setTimeout(poll, 5000);
        }
      }
    };

    poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [queryKey, checkoutUrl]);

  // 2. Initiate payment attempt once if no checkout_url or TAN exists yet
  const initiatePayment = async (providerOverride?: 'paychangu' | 'onekhusa') => {
    if (!orderId) {
      setError('Missing orderId in URL. Return to /checkout and create an order first.');
      return;
    }

    const provider = providerOverride || (providerParam === 'onekhusa' ? 'onekhusa' : 'paychangu');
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

      // Refresh status immediately so latestAttempt (including TAN) renders
      const statusRes = await fetch(`/api/payments/status?${queryKey}`, {
        cache: 'no-store',
      });
      if (statusRes.ok) {
        setStatusData(await statusRes.json());
      }
    } catch {
      setError('Network error while contacting payment gateway');
    } finally {
      setIsInitiating(false);
    }
  };

  // 3. Auto-redirect hosted PayChangu checkout once URL is ready
  useEffect(() => {
    const activeProvider = statusData?.latestAttempt?.provider || providerParam;
    const isTerminal = Boolean(statusData?.isTerminal);

    if (
      checkoutUrl &&
      activeProvider === 'paychangu' &&
      !isTerminal &&
      !hasAutoRedirected
    ) {
      setHasAutoRedirected(true);
      window.location.assign(checkoutUrl);
    }
  }, [checkoutUrl, statusData, providerParam, hasAutoRedirected]);

  const paymentStatus = String(statusData?.order?.paymentStatus || 'pending').toLowerCase();
  const attempt = statusData?.latestAttempt;

  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <div className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wider text-neutral-500">
          SpectrumCosmo Checkout
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-neutral-900">
          Complete Your Payment
        </h1>

        {!queryKey && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Missing <code>orderId</code> or <code>tx_ref</code>.{' '}
            <Link href="/checkout" className="underline font-medium">
              Go back to checkout
            </Link>
            .
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {statusData && (
          <div className="mt-5 space-y-3 rounded-lg bg-neutral-50 p-4 text-sm">
            <div className="flex justify-between">
              <span className="text-neutral-500">Order</span>
              <span className="font-medium text-neutral-900">
                {statusData.order.orderNumber}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Amount</span>
              <span className="font-medium text-neutral-900">
                {statusData.order.currency} {statusData.order.totalAmount.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Payment Status</span>
              <span className="font-semibold uppercase text-neutral-900">
                {paymentStatus}
              </span>
            </div>
            {attempt?.provider && (
              <div className="flex justify-between">
                <span className="text-neutral-500">Gateway</span>
                <span className="font-medium uppercase text-neutral-900">
                  {attempt.provider} {attempt.flow ? `(${attempt.flow})` : ''}
                </span>
              </div>
            )}
          </div>
        )}

        {attempt?.flow === 'direct_push' && attempt.tan && !statusData?.isTerminal && (
          <div className="mt-5 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
            <p className="font-semibold">Approve on your phone</p>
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

        {paymentStatus === 'paid' && (
          <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            Payment confirmed. Your order is settled.
          </div>
        )}

        {paymentStatus === 'reversed' && (
          <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            This payment was reversed. Please contact support before re-ordering.
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          {checkoutUrl && paymentStatus !== 'paid' && (
            <a
              href={checkoutUrl}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800"
            >
              Continue to PayChangu
            </a>
          )}

          {!checkoutUrl && paymentStatus !== 'paid' && queryKey && (
            <button
              type="button"
              disabled={isInitiating}
              onClick={() => initiatePayment('paychangu')}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {isInitiating ? 'Starting PayChangu…' : 'Pay with PayChangu'}
            </button>
          )}

          <button
            type="button"
            onClick={() => router.push('/account/orders')}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-neutral-300 px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
          >
            View Orders
          </button>
        </div>
      </div>
    </main>
  );
}

export default function CheckoutPaymentPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-neutral-500">Loading payment…</div>}>
      <PaymentHandoffContent />
    </Suspense>
  );
}
