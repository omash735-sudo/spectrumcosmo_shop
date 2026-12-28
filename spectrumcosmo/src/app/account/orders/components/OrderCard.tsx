'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Package,
  Calendar,
  ChevronRight,
  CreditCard,
  CheckCircle2,
  Eye,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Order } from '@/lib/types/order';
import { STATUS_CONFIG, PAYMENT_STATUS_CONFIG } from '@/lib/order-status';
import { orderService } from '@/lib/services/orderService';
import PaymentProofUpload from './PaymentProofUpload';
import OrderTimeline from './OrderTimeline';

interface OrderCardProps {
  order: Order;
  onRefresh: () => void;
}

const CLOUDINARY_CLOUD_NAME =
  process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'dfsvnaslv';
const CLOUDINARY_UPLOAD_PRESET =
  process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET || 'spectrumcosmo_unsigned_upload';

const AUTO_PROVIDERS = new Set(['paychangu', 'onekhusa']);

function parseAmount(amount: any): number {
  if (typeof amount === 'number') return amount;
  if (typeof amount === 'string') {
    const cleaned = amount.replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function formatCurrency(amount: number, currency: string = 'MWK'): string {
  if (currency === 'MWK') {
    return `MWK ${amount.toLocaleString()}`;
  }
  return `${currency} ${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function OrderCard({ order, onRefresh }: OrderCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const statusConfig = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
  const StatusIcon = statusConfig.icon;

  const paymentStatusKey = String(order.payment_status ?? 'pending').toLowerCase();
  const paymentConfig =
    PAYMENT_STATUS_CONFIG[paymentStatusKey] || PAYMENT_STATUS_CONFIG.pending;

  const normalizedMethod = (order.payment_method || '').toLowerCase();
  const isAutomatedRail = AUTO_PROVIDERS.has(normalizedMethod);
  const isPaid = order.payment_status === 'paid';
  const hasProof = Boolean(order.proof_of_payment_url);

  const canUploadProof =
    order.status === 'pending' && !isPaid && !isAutomatedRail && !hasProof;
  const canRetryGateway =
    order.status !== 'cancelled' && !isPaid && isAutomatedRail;

  const orderDisplayNumber = order.order_number || `#${order.id.slice(-8)}`;
  const deliveryMethod = order.custom_delivery_method || 'Not specified';
  const displayCurrency = order.checkout_currency || order.currency || 'MWK';
  const totalAmount = parseAmount(order.checkout_amount || order.total_amount);

  const orderTxRef =
    (order as any).tx_ref || (order as any).payment_reference || '';
  const retryPaymentHref = (() => {
    const params = new URLSearchParams({
      orderId: order.id,
      rail: 'automated',
      provider: normalizedMethod,
    });
    if (orderTxRef) params.set('tx_ref', String(orderTxRef));
    return `/checkout/payment?${params.toString()}`;
  })();

  const handleUploadProof = async (file: File, note: string, transactionRef: string) => {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

      const uploadRes = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
        {
          method: 'POST',
          body: formData,
        }
      );
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok || !uploadData.secure_url) {
        throw new Error(uploadData?.error?.message || 'Upload failed');
      }

      await orderService.uploadPaymentProof(
        order.id,
        uploadData.secure_url,
        note,
        transactionRef
      );

      toast.success('Payment proof submitted! Admin will review shortly.');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || 'Upload failed');
      throw err;
    } finally {
      setUploading(false);
    }
  };

  const handleCancelOrder = async () => {
    setCancelling(true);
    try {
      await orderService.cancelOrder(order.id);
      toast.success('Order cancelled');
      setConfirmCancel(false);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to cancel order');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="bg-[var(--background-card)] rounded-xl border border-[var(--border)] overflow-hidden">
      <div className="p-3.5 sm:p-4 md:p-5 border-b border-[var(--border)] bg-[var(--background-secondary)]">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[var(--primary)]/10 flex items-center justify-center">
              <Package size={14} className="text-[var(--primary)] sm:w-[18px] sm:h-[18px]" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-mono font-medium text-[var(--foreground)]">
                {orderDisplayNumber}
              </p>
              <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-[var(--foreground-muted)] mt-0.5">
                <Calendar size={10} className="sm:w-3 sm:h-3" />
                <span>{new Date(order.created_at).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <span
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-medium ${statusConfig.bg} ${statusConfig.color}`}
            >
              <StatusIcon size={10} className="sm:w-3 sm:h-3" />
              {statusConfig.label}
            </span>
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              className="text-[var(--foreground-muted)] hover:text-[var(--primary)] transition p-1"
              aria-label="Toggle order details"
            >
              <ChevronRight
                size={16}
                className={`transition-transform ${isExpanded ? 'rotate-90' : ''}`}
              />
            </button>
          </div>
        </div>
      </div>

      <div className="p-3.5 sm:p-4 md:p-5">
        <div className="flex flex-wrap justify-between items-start gap-3 sm:gap-4">
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-[var(--foreground)] text-sm sm:text-base">
              {order.items && order.items.length > 0 ? order.items[0].product_name : 'Order'}
              {order.items && order.items.length > 1 && ` +${order.items.length - 1} more`}
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[var(--foreground-muted)]">
              <span className="flex items-center gap-1">
                <CreditCard size={12} />
                {order.payment_method || 'Manual'}
              </span>
              <span className="w-px h-3 bg-[var(--border)]" />
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${paymentConfig.bg} ${paymentConfig.color}`}
              >
                {paymentConfig.label}
              </span>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs text-[var(--foreground-muted)]">Total</p>
            <p className="text-base sm:text-lg font-bold text-[var(--primary)] tabular-nums">
              {formatCurrency(totalAmount, displayCurrency)}
            </p>
          </div>
        </div>
      </div>

      {isExpanded && (
        <div className="border-t border-[var(--border)] p-3.5 sm:p-4 md:p-5 space-y-4 bg-[var(--background)]/50">
          {order.items && order.items.length > 0 && (
            <div className="space-y-2">
              <p className="font-medium text-sm text-[var(--foreground)]">Items</p>
              {order.items.map((item, idx) => {
                const itemTotal = parseAmount(item.total_price || 0);
                return (
                  <div
                    key={idx}
                    className="flex items-center gap-3 text-sm py-1 border-b border-[var(--border)] last:border-0"
                  >
                    <div className="w-10 h-10 bg-[var(--background-secondary)] rounded-lg overflow-hidden shrink-0">
                      {item.image_url ? (
                        <Image
                          src={item.image_url}
                          alt={item.product_name}
                          width={40}
                          height={40}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[var(--background)] flex items-center justify-center">
                          <Package size={16} className="text-[var(--foreground-muted)]" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="text-[var(--foreground)]">{item.product_name}</p>
                      <p className="text-xs text-[var(--foreground-muted)]">Qty: {item.quantity}</p>
                    </div>
                    <p className="text-sm font-medium text-[var(--foreground)] tabular-nums">
                      {formatCurrency(itemTotal, displayCurrency)}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-[var(--foreground-muted)] font-medium">Delivery Address</p>
              <p className="text-[var(--foreground)]">{order.delivery_address || 'N/A'}</p>
              <p className="text-xs text-[var(--foreground-muted)] mt-1">
                Courier: {deliveryMethod}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--foreground-muted)] font-medium">Payment Details</p>
              <p className="text-[var(--foreground)]">Method: {order.payment_method || 'Manual'}</p>
              <p className="text-xs text-[var(--foreground-muted)]">
                Status: {paymentConfig.label}
              </p>
            </div>
          </div>

          {canRetryGateway && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                <AlertCircle size={16} className="shrink-0" />
                <span>Automated gateway payment is still pending.</span>
              </div>
              <Link
                href={retryPaymentHref}
                className="inline-flex items-center justify-center rounded-lg bg-[var(--primary)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)] transition"
              >
                Continue Payment
              </Link>
            </div>
          )}

          {canUploadProof && (
            <PaymentProofUpload
              orderId={order.id}
              onUpload={handleUploadProof}
              uploading={uploading}
            />
          )}

          {hasProof && (
            <div className="bg-green-50 dark:bg-green-950/30 rounded-xl p-3.5 sm:p-4 border border-green-200 dark:border-green-800">
              <div className="flex items-center gap-2 mb-1.5">
                <CheckCircle2 size={14} className="text-green-600 dark:text-green-400" />
                <p className="font-medium text-green-800 dark:text-green-400 text-sm">
                  Payment Proof Submitted
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.open(order.proof_of_payment_url!, '_blank')}
                className="text-[var(--primary)] hover:text-[var(--primary-hover)] text-xs sm:text-sm underline flex items-center gap-1 transition"
              >
                <Eye size={12} /> View uploaded proof
              </button>
              {order.payment_note && (
                <p className="text-xs text-green-600 dark:text-green-500 mt-2">
                  Note: {order.payment_note}
                </p>
              )}
            </div>
          )}

          <OrderTimeline order={order} />

          {order.status === 'pending' && !isPaid && confirmCancel && (
            <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-red-800 dark:text-red-200 font-medium">
                Confirm cancelling this order?
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCancelOrder}
                  disabled={cancelling}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {cancelling && <Loader2 size={12} className="animate-spin" />}
                  Cancel Now
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  disabled={cancelling}
                  className="rounded-lg border border-red-300 bg-[var(--background-card)] px-3 py-1.5 text-[var(--foreground)]"
                >
                  Keep
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={`/account/orders/detail?orderId=${order.id}`}
              className="text-sm text-[var(--primary)] hover:text-[var(--primary-hover)] font-medium flex items-center gap-1"
            >
              <Eye size={14} /> View Details
            </Link>
            {order.status === 'pending' && !isPaid && !confirmCancel && (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="text-sm text-red-600 dark:text-red-400 hover:text-red-700 font-medium"
              >
                Cancel Order
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
