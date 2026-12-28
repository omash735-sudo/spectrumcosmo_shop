'use client';

import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  Loader2,
  Truck,
  Package,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  MapPin,
  Phone,
  ShoppingBag,
  ArrowLeft,
  Printer,
  MessageCircle,
  CreditCard,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { orderService } from '@/lib/services/orderService';
import { formatCurrencyAmount, type CurrencyCode } from '@/lib/currency';

interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  phone_number: string;
  delivery_address: string;
  total_amount: number;
  subtotal: number;
  shipping_cost: number;
  discount_amount: number;
  status: string;
  payment_method: string;
  payment_status: string;
  created_at: string;
  paid_at: string | null;
  tracking_number: string | null;
  tracking_notes: string | null;
  admin_notes: string | null;
  delivered_at: string | null;
  promo_code: string | null;
  referral_code: string | null;
  custom_delivery_method: string | null;
  delivery_fee: number | null;
  currency: string | null;
  items: Array<{
    product_name: string;
    quantity: number;
    unit_price: number;
    total_price: number;
    image_url?: string;
  }>;
}

interface StatusHistory {
  id: number;
  old_status: string;
  new_status: string;
  changed_by: string;
  notes: string;
  changed_at: string;
  status_name: string;
  color: string;
}

const AUTO_PROVIDERS = new Set(['paychangu', 'onekhusa']);
const SUPPORTED_CURRENCIES = new Set<CurrencyCode>(['MWK', 'USD', 'ZAR', 'GBP', 'EUR']);

function normalizeCurrencyCode(raw: string | null | undefined): CurrencyCode {
  const upper = String(raw || 'MWK').trim().toUpperCase() as CurrencyCode;
  return SUPPORTED_CURRENCIES.has(upper) ? upper : 'MWK';
}

const statusConfig: Record<
  string,
  { label: string; color: string; bg: string; icon: any; step: number }
> = {
  pending: {
    label: 'Order Placed',
    color: 'text-yellow-700 dark:text-yellow-400',
    bg: 'bg-yellow-50 dark:bg-yellow-950/30',
    icon: Clock,
    step: 1,
  },
  awaiting_verification: {
    label: 'Payment Under Review',
    color: 'text-blue-700 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-950/30',
    icon: Clock,
    step: 1,
  },
  processing: {
    label: 'Processing',
    color: 'text-blue-700 dark:text-blue-400',
    bg: 'bg-blue-50 dark:bg-blue-950/30',
    icon: Package,
    step: 2,
  },
  shipped: {
    label: 'Shipped',
    color: 'text-purple-700 dark:text-purple-400',
    bg: 'bg-purple-50 dark:bg-purple-950/30',
    icon: Truck,
    step: 3,
  },
  delivered: {
    label: 'Delivered',
    color: 'text-green-700 dark:text-green-400',
    bg: 'bg-green-50 dark:bg-green-950/30',
    icon: CheckCircle2,
    step: 4,
  },
  cancelled: {
    label: 'Cancelled',
    color: 'text-red-700 dark:text-red-400',
    bg: 'bg-red-50 dark:bg-red-950/30',
    icon: XCircle,
    step: 0,
  },
};

export default function OrderDetailPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get('orderId');

  const [order, setOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<StatusHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const fetchOrderDetails = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await fetch(`/api/account/orders/${orderId}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load order');
      const data = await res.json();
      setOrder(data.order);
      setHistory(data.history || []);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load order details');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (!orderId) {
      router.replace('/account/orders');
      return;
    }
    fetchOrderDetails();
  }, [orderId, router, fetchOrderDetails]);

  const handleDownloadInvoice = async () => {
    if (!orderId) {
      toast.error('Order ID not found');
      return;
    }

    try {
      const res = await fetch(`/api/orders/${orderId}/invoice`);
      if (!res.ok) throw new Error('Failed to generate invoice');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `invoice-${orderId.slice(-8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success('Invoice downloaded');
    } catch {
      toast.error('Failed to download invoice');
    }
  };

  const handleConfirmDelivery = async (response: 'received' | 'not_received') => {
    if (!orderId) {
      toast.error('Order ID not found');
      return;
    }

    setConfirming(true);
    try {
      const res = await fetch(`/api/account/orders/${orderId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ response }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to confirm delivery');

      toast.success(data.message);
      setShowConfirmModal(false);

      if (data.redirectTo) {
        router.push(data.redirectTo);
      } else {
        await fetchOrderDetails();
      }
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setConfirming(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!orderId) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await orderService.cancelOrder(orderId);
      toast.success('Order cancelled');
      setConfirmCancelOpen(false);
      await fetchOrderDetails();
    } catch (err: any) {
      const msg = err?.message || 'Failed to cancel order';
      setCancelError(msg);
      toast.error(msg);
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="animate-spin text-[var(--primary)] w-8 h-8 sm:w-10 sm:h-10 mx-auto mb-3" />
          <p className="text-[var(--foreground-muted)] text-sm sm:text-base">
            Loading order details...
          </p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center">
          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-red-50 dark:bg-red-950/30 rounded-full flex items-center justify-center mx-auto mb-3 sm:mb-4">
            <AlertCircle size={28} className="text-red-500 sm:w-8 sm:h-8" />
          </div>
          <p className="text-[var(--foreground-muted)] text-sm sm:text-base">Order not found</p>
          <Link
            href="/account/orders"
            className="mt-3 sm:mt-4 inline-block text-[var(--primary)] hover:text-[var(--primary-hover)] text-sm"
          >
            &lt;- Back to Orders
          </Link>
        </div>
      </div>
    );
  }

  const displayCurrency = normalizeCurrencyCode(order.currency);
  const currentStatus = statusConfig[order.status] || statusConfig.pending;
  const CurrentIcon = currentStatus.icon;
  const showConfirmButton = order.status === 'delivered' && !order.delivered_at;
  const canCancel = order.status === 'pending' && order.payment_status !== 'paid';

  const normalizedMethod = (order.payment_method || '').toLowerCase();
  const isAutomatedRail = AUTO_PROVIDERS.has(normalizedMethod);
  const needsPaymentAction =
    order.status !== 'cancelled' && order.payment_status !== 'paid';

  const deliveryMethod = order.custom_delivery_method || 'Not specified';
  const deliveryFeeDisplay =
    order.delivery_fee && order.delivery_fee > 0
      ? formatCurrencyAmount(order.delivery_fee, displayCurrency)
      : 'To be confirmed';

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 md:px-6 py-4 sm:py-6 md:py-8">
      <div className="manga-bg hero-manga rounded-xl sm:rounded-2xl overflow-hidden mb-5 sm:mb-6">
        <div className="relative z-10 p-4 sm:p-5 md:p-6 bg-[var(--background-card)]/95">
          <Link
            href="/account/orders"
            className="inline-flex items-center gap-1 text-[var(--foreground-muted)] hover:text-[var(--primary)] text-xs sm:text-sm mb-3 sm:mb-4 transition group"
          >
            <ArrowLeft size={14} className="group-hover:-translate-x-0.5 transition" />
            Back to Orders
          </Link>
          <div className="flex flex-wrap justify-between items-start gap-3 sm:gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-[var(--foreground)]">
                Order Details
              </h1>
              <p className="text-[var(--foreground-muted)] text-xs sm:text-sm mt-0.5 sm:mt-1">
                Order #{order.order_number || order.id.slice(-8)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadInvoice}
              className="flex items-center gap-1.5 px-3 py-2 border border-[var(--border)] rounded-xl text-xs sm:text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition"
            >
              <Printer size={14} />
              <span>Invoice</span>
            </button>
          </div>
        </div>
      </div>

      <div className={`${currentStatus.bg} rounded-xl sm:rounded-2xl p-4 sm:p-5 mb-6 sm:mb-8 border border-[var(--border)]`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[var(--background-card)] shadow-sm flex items-center justify-center border border-[var(--border)]">
            <CurrentIcon size={20} className={`${currentStatus.color} sm:w-6 sm:h-6`} />
          </div>
          <div>
            <h2 className={`font-bold text-base sm:text-lg ${currentStatus.color}`}>
              {currentStatus.label}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--foreground-muted)] mt-0.5">
              {order.status === 'delivered'
                ? `Your order was delivered on ${new Date(
                    order.delivered_at || order.created_at
                  ).toLocaleDateString()}`
                : order.status === 'shipped'
                ? `Your order is on its way! Tracking: ${order.tracking_number || 'N/A'}`
                : `Order status: ${currentStatus.label}`}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:gap-3 mb-6 sm:mb-8">
        {needsPaymentAction && (
          <Link
            href={`/checkout/payment?orderId=${encodeURIComponent(order.id)}${
              isAutomatedRail ? `&rail=automated&provider=${encodeURIComponent(normalizedMethod)}` : ''
            }`}
            className="inline-flex items-center gap-1.5 bg-[var(--primary)] text-white px-4 py-2 rounded-xl font-medium text-xs sm:text-sm hover:bg-[var(--primary-hover)] transition shadow-sm"
          >
            <CreditCard size={15} />
            {isAutomatedRail ? 'Complete Gateway Payment' : 'Upload / View Payment Proof'}
          </Link>
        )}

        {order.status === 'shipped' && order.tracking_number && (
          <Link
            href={`/account/orders/tracking?orderId=${orderId}`}
            className="inline-flex items-center gap-1.5 bg-[var(--primary)] text-white px-4 py-2 rounded-xl font-medium text-xs sm:text-sm hover:bg-[var(--primary-hover)] transition shadow-sm"
          >
            <Truck size={15} />
            Track Order
          </Link>
        )}

        {showConfirmButton && (
          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            className="inline-flex items-center gap-1.5 bg-green-600 text-white px-4 py-2 rounded-xl font-medium text-xs sm:text-sm hover:bg-green-700 transition shadow-sm"
          >
            <CheckCircle2 size={15} />
            Confirm Delivery
          </button>
        )}

        {canCancel && !confirmCancelOpen && (
          <button
            type="button"
            onClick={() => {
              setCancelError(null);
              setConfirmCancelOpen(true);
            }}
            className="inline-flex items-center gap-1.5 bg-red-600 text-white px-4 py-2 rounded-xl font-medium text-xs sm:text-sm hover:bg-red-700 transition shadow-sm"
          >
            <XCircle size={15} />
            Cancel Order
          </button>
        )}

        <Link
          href="/products"
          className="inline-flex items-center gap-1.5 px-4 py-2 border border-[var(--border)] rounded-xl font-medium text-xs sm:text-sm text-[var(--foreground)] hover:bg-[var(--background-secondary)] transition"
        >
          <ShoppingBag size={15} />
          Shop Again
        </Link>
      </div>

      {canCancel && confirmCancelOpen && (
        <div className="mb-6 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={18} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <p className="font-semibold text-red-900 dark:text-red-200">
                Cancel this order?
              </p>
              <p className="text-red-700 dark:text-red-300 mt-0.5">
                This action cannot be undone. Any pending payment attempt will stop.
              </p>
              {cancelError && (
                <p className="text-red-800 dark:text-red-200 font-medium mt-1">{cancelError}</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCancelOrder}
              disabled={cancelling}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {cancelling && <Loader2 size={14} className="animate-spin" />}
              {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmCancelOpen(false);
                setCancelError(null);
              }}
              disabled={cancelling}
              className="rounded-lg border border-red-300 dark:border-red-700 bg-[var(--background-card)] px-4 py-2 text-xs sm:text-sm font-medium text-[var(--foreground)]"
            >
              Keep Order
            </button>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4 sm:gap-6 mb-6 sm:mb-8">
        <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] p-4 sm:p-5 shadow-sm">
          <h3 className="font-semibold text-[var(--foreground)] mb-3 flex items-center gap-2 text-sm sm:text-base">
            <Package size={15} className="text-[var(--primary)]" />
            Order Information
          </h3>
          <div className="space-y-2.5 text-xs sm:text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-[var(--foreground-muted)]">Order Date</span>
              <span className="text-[var(--foreground)]">
                {new Date(order.created_at).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[var(--foreground-muted)]">Payment Method</span>
              <span className="text-[var(--foreground)]">
                {order.payment_method || 'Manual'}
              </span>
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className="text-[var(--foreground-muted)]">Payment Status</span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                  order.payment_status === 'paid'
                    ? 'bg-green-100 dark:bg-green-950/30 text-green-700 dark:text-green-400'
                    : 'bg-yellow-100 dark:bg-yellow-950/30 text-yellow-700 dark:text-yellow-400'
                }`}
              >
                {order.payment_status === 'paid' ? 'Paid' : order.payment_status || 'Pending'}
              </span>
            </div>
            {order.promo_code && (
              <div className="flex justify-between gap-2">
                <span className="text-[var(--foreground-muted)]">Promo Code</span>
                <span className="text-green-600 dark:text-green-400 font-mono text-xs">
                  {order.promo_code}
                </span>
              </div>
            )}
            {order.tracking_number && (
              <div className="flex justify-between gap-2">
                <span className="text-[var(--foreground-muted)]">Tracking Number</span>
                <span className="font-mono text-xs text-[var(--foreground)]">
                  {order.tracking_number}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] p-4 sm:p-5 shadow-sm">
          <h3 className="font-semibold text-[var(--foreground)] mb-3 flex items-center gap-2 text-sm sm:text-base">
            <Truck size={15} className="text-[var(--primary)]" />
            Delivery Information
          </h3>
          <div className="space-y-2.5 text-xs sm:text-sm">
            <div className="flex gap-2">
              <User size={14} className="text-[var(--foreground-muted)] mt-0.5 shrink-0" />
              <div>
                <p className="text-[var(--foreground)]">{order.customer_name}</p>
                <p className="text-xs text-[var(--foreground-muted)] break-all">
                  {order.customer_email}
                </p>
                <p className="text-xs text-[var(--foreground-muted)] flex items-center gap-1 mt-0.5">
                  <Phone size={11} /> {order.phone_number}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <MapPin size={14} className="text-[var(--foreground-muted)] mt-0.5 shrink-0" />
              <p className="text-[var(--foreground)] break-words">{order.delivery_address}</p>
            </div>
            <div className="flex gap-2">
              <Truck size={14} className="text-[var(--foreground-muted)] mt-0.5 shrink-0" />
              <div>
                <p className="text-[var(--foreground)]">Courier: {deliveryMethod}</p>
                <p className="text-xs text-[var(--foreground-muted)]">Fee: {deliveryFeeDisplay}</p>
              </div>
            </div>
            {order.tracking_notes && (
              <div className="mt-2 p-2 bg-[var(--background-secondary)] rounded-lg border border-[var(--border)]">
                <p className="text-xs text-[var(--foreground-muted)]">Courier Note:</p>
                <p className="text-xs text-[var(--foreground)]">{order.tracking_notes}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] overflow-hidden mb-6 sm:mb-8 shadow-sm">
        <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-[var(--border)] bg-[var(--background-secondary)]">
          <h3 className="font-semibold text-[var(--foreground)] text-sm sm:text-base flex items-center gap-2">
            <ShoppingBag size={15} className="text-[var(--primary)]" />
            Order Items ({order.items?.length || 0})
          </h3>
        </div>
        <div className="divide-y divide-[var(--border)]">
          {order.items?.map((item, idx) => (
            <div
              key={idx}
              className="p-3 sm:p-4 flex gap-3 hover:bg-[var(--background-secondary)] transition"
            >
              <div className="w-12 h-12 sm:w-16 sm:h-16 bg-[var(--background-secondary)] rounded-xl overflow-hidden shrink-0">
                {item.image_url ? (
                  <Image
                    src={item.image_url}
                    alt={item.product_name}
                    width={64}
                    height={64}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Package size={18} className="text-[var(--foreground-muted)]" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-[var(--foreground)] text-xs sm:text-sm break-words">
                  {item.product_name}
                </p>
                <p className="text-xs text-[var(--foreground-muted)]">Qty: {item.quantity}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-semibold text-[var(--foreground)] text-xs sm:text-sm tabular-nums">
                  {formatCurrencyAmount(item.total_price, displayCurrency)}
                </p>
                <p className="text-xs text-[var(--foreground-muted)] tabular-nums">
                  {formatCurrencyAmount(item.unit_price, displayCurrency)} each
                </p>
              </div>
            </div>
          ))}
          <div className="p-3 sm:p-4 bg-[var(--background-secondary)]">
            <div className="space-y-1.5 max-w-xs ml-auto text-xs sm:text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--foreground-muted)]">Subtotal</span>
                <span className="text-[var(--foreground)] tabular-nums">
                  {formatCurrencyAmount(order.subtotal || order.total_amount, displayCurrency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--foreground-muted)]">Delivery Fee</span>
                <span className="text-[var(--foreground)] tabular-nums">{deliveryFeeDisplay}</span>
              </div>
              {order.discount_amount > 0 && (
                <div className="flex justify-between text-green-600 dark:text-green-400">
                  <span>Discount</span>
                  <span className="tabular-nums">
                    - {formatCurrencyAmount(order.discount_amount, displayCurrency)}
                  </span>
                </div>
              )}
              <div className="border-t border-[var(--border)] pt-2 flex justify-between font-bold">
                <span className="text-[var(--foreground)] text-sm sm:text-base">Total</span>
                <span className="text-[var(--primary)] text-base sm:text-lg tabular-nums">
                  {formatCurrencyAmount(order.total_amount, displayCurrency)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {history.length > 0 && (
        <div className="manga-bg cards-manga rounded-xl border border-[var(--border)] overflow-hidden mb-6 sm:mb-8 shadow-sm">
          <div className="relative z-10 bg-[var(--background-card)] p-4 sm:p-5">
            <h3 className="font-semibold text-[var(--foreground)] mb-4 flex items-center gap-2 text-sm sm:text-base">
              <Clock size={15} className="text-[var(--primary)]" />
              Order Timeline
            </h3>
            <div className="relative">
              <div className="absolute left-4 sm:left-5 top-0 bottom-0 w-0.5 bg-[var(--border)]" />
              <div className="space-y-4 sm:space-y-6">
                {history.map((event) => (
                  <div key={event.id} className="relative flex gap-3 sm:gap-4">
                    <div className="relative z-10">
                      <div
                        className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center ${
                          event.color === 'green'
                            ? 'bg-green-100 dark:bg-green-950/30'
                            : event.color === 'orange'
                            ? 'bg-[var(--primary)]/10'
                            : 'bg-[var(--background-secondary)]'
                        }`}
                      >
                        {event.new_status === 'delivered' ? (
                          <CheckCircle2 size={14} className="text-green-600 dark:text-green-400" />
                        ) : event.new_status === 'shipped' ? (
                          <Truck size={14} className="text-purple-600 dark:text-purple-400" />
                        ) : (
                          <Package size={14} className="text-[var(--primary)]" />
                        )}
                      </div>
                    </div>
                    <div className="flex-1 pb-2">
                      <p className="font-semibold text-[var(--foreground)] text-xs sm:text-sm">
                        {event.status_name || event.new_status}
                      </p>
                      <p className="text-xs text-[var(--foreground-muted)]">
                        {new Date(event.changed_at).toLocaleString()}
                      </p>
                      {event.notes && (
                        <p className="text-xs text-[var(--foreground-muted)] mt-0.5">
                          {event.notes}
                        </p>
                      )}
                      <p className="text-xs text-[var(--foreground-muted)] mt-0.5">
                        by {event.changed_by}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {order.admin_notes && (
        <div className="bg-yellow-50 dark:bg-yellow-950/30 rounded-xl border border-yellow-200 dark:border-yellow-800 p-4 mb-6 sm:mb-8">
          <div className="flex items-start gap-2">
            <MessageCircle size={16} className="text-yellow-600 dark:text-yellow-400 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-medium text-yellow-800 dark:text-yellow-400">
                Note from Admin
              </p>
              <p className="text-xs sm:text-sm text-yellow-700 dark:text-yellow-500">
                {order.admin_notes}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="bg-[var(--background-secondary)] rounded-xl p-4 sm:p-5 text-center border border-[var(--border)]">
        <h3 className="font-semibold text-[var(--foreground)] text-sm sm:text-base mb-1">
          Need Help With Your Order?
        </h3>
        <p className="text-xs text-[var(--foreground-muted)] mb-3">
          Our support team is here to assist you
        </p>
        <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
          <Link
            href="/contact"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--primary)] text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-[var(--primary-hover)] transition"
          >
            <MessageCircle size={14} />
            Contact Support
          </Link>
          <Link
            href="/faq"
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[var(--border)] rounded-lg text-xs sm:text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background-card)] transition"
          >
            <HelpCircle size={14} />
            View FAQ
          </Link>
        </div>
      </div>

      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-[var(--background-card)] rounded-xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-xl border border-[var(--border)]">
            <div className="text-center mb-4">
              <div className="w-14 h-14 bg-green-100 dark:bg-green-950/30 rounded-full flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 size={26} className="text-green-600 dark:text-green-400" />
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[var(--foreground)]">
                Confirm Delivery
              </h2>
              <p className="text-[var(--foreground-muted)] text-xs sm:text-sm mt-1">
                Did you receive your order?
              </p>
            </div>
            <div className="flex gap-3 mt-5">
              <button
                type="button"
                onClick={() => handleConfirmDelivery('received')}
                disabled={confirming}
                className="flex-1 bg-green-600 text-white py-2.5 rounded-xl font-medium text-sm hover:bg-green-700 transition disabled:opacity-50"
              >
                {confirming ? (
                  <Loader2 className="animate-spin inline mr-1.5" size={14} />
                ) : (
                  <CheckCircle2 size={14} className="inline mr-1.5" />
                )}
                Yes, Received
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDelivery('not_received')}
                disabled={confirming}
                className="flex-1 bg-red-600 text-white py-2.5 rounded-xl font-medium text-sm hover:bg-red-700 transition disabled:opacity-50"
              >
                <XCircle size={14} className="inline mr-1.5" />
                Not Received
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowConfirmModal(false)}
              className="w-full mt-3 text-[var(--foreground-muted)] text-xs sm:text-sm py-2 hover:text-[var(--foreground)] transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function User(props: any) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function HelpCircle(props: any) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}
