'use client';

import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowLeft,
  Loader2,
  Package,
  Truck,
  CreditCard,
  Save,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { formatCurrencyAmount, type CurrencyCode } from '@/lib/currency';

interface AdminOrderItem {
  product_name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

interface AdminOrder {
  id: string;
  order_number: string | null;
  customer_name: string;
  customer_email: string;
  phone_number: string;
  location: string;
  total_amount: number;
  subtotal: number;
  status: string;
  payment_method: string;
  payment_status: string;
  proof_of_payment_url?: string | null;
  payment_note?: string | null;
  custom_delivery_method?: string | null;
  discount_amount?: number | null;
  promo_code?: string | null;
  referral_code?: string | null;
  tracking_number?: string | null;
  tracking_notes?: string | null;
  admin_notes?: string | null;
  created_at: string;
  updated_at?: string | null;
  delivered_at?: string | null;
  paid_at?: string | null;
  invoice_number?: string | null;
  currency?: string | null;
  items: AdminOrderItem[];
}

const SUPPORTED_CURRENCIES = new Set<CurrencyCode>(['MWK', 'USD', 'ZAR', 'GBP', 'EUR']);

function normalizeCurrencyCode(raw: string | null | undefined): CurrencyCode {
  const normalized = String(raw || 'MWK').trim().toUpperCase() as CurrencyCode;
  return SUPPORTED_CURRENCIES.has(normalized) ? normalized : 'MWK';
}

const ORDER_STATUSES = [
  'pending',
  'awaiting_verification',
  'approved',
  'processing',
  'shipped',
  'delivered',
  'declined',
  'cancelled',
];

export default function AdminOrderDetailPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get('orderId') || searchParams.get('id');

  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [status, setStatus] = useState('pending');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [trackingNotes, setTrackingNotes] = useState('');
  const [adminNotes, setAdminNotes] = useState('');

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/orders', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) {
        router.replace('/admin/login');
        return;
      }
      if (!res.ok) throw new Error('Failed to load admin orders');

      const data = await res.json();
      const found: AdminOrder | undefined = (data.orders || []).find(
        (o: AdminOrder) => o.id === orderId
      );

      if (!found) {
        setOrder(null);
        return;
      }

      setOrder(found);
      setStatus(found.status || 'pending');
      setTrackingNumber(found.tracking_number || '');
      setTrackingNotes(found.tracking_notes || '');
      setAdminNotes(found.admin_notes || '');
    } catch (err) {
      console.error(err);
      toast.error('Failed to load order details');
    } finally {
      setLoading(false);
    }
  }, [orderId, router]);

  useEffect(() => {
    if (!orderId) {
      router.replace('/admin/orders');
      return;
    }
    loadOrder();
  }, [orderId, router, loadOrder]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;

    setSaving(true);
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: order.id,
          status,
          trackingNumber: trackingNumber.trim() || undefined,
          trackingNotes: trackingNotes.trim() || undefined,
          adminNotes: adminNotes.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update order');

      toast.success('Order updated');
      await loadOrder();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update order');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!order) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/orders?id=${encodeURIComponent(order.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete order');

      toast.success('Order deleted');
      router.replace('/admin/orders');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete order');
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="animate-spin text-[var(--primary)] w-8 h-8" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 text-center">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
        <h1 className="text-xl font-bold text-[var(--foreground)] mb-1">Order Not Found</h1>
        <p className="text-sm text-[var(--foreground-muted)] mb-5">
          No admin order matched ID {orderId}.
        </p>
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--primary)] text-white text-sm font-medium"
        >
          <ArrowLeft size={16} />
          Back to Admin Orders
        </Link>
      </div>
    );
  }

  const currencyCode = normalizeCurrencyCode(order.currency);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1.5 text-sm text-[var(--foreground-muted)] hover:text-[var(--foreground)] mb-2"
          >
            <ArrowLeft size={16} />
            Back to Orders
          </Link>
          <h1 className="text-2xl font-bold text-[var(--foreground)]">
            Order #{order.order_number || order.id.slice(-8)}
          </h1>
          <p className="text-xs text-[var(--foreground-muted)] font-mono">{order.id}</p>
        </div>

        {!confirmDeleteOpen ? (
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 text-sm font-medium"
          >
            <Trash2 size={15} />
            Delete Order
          </button>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/30 px-3 py-2">
            <span className="text-xs font-medium text-red-700 dark:text-red-300">
              Delete permanently?
            </span>
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold disabled:opacity-50"
            >
              {deleting ? 'Deleting...' : 'Confirm'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={deleting}
              className="px-2.5 py-1.5 rounded-lg border border-red-300 text-xs text-[var(--foreground)]"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-[var(--background-card)] rounded-2xl border border-[var(--border)] p-5 space-y-2 text-sm">
          <h2 className="font-semibold text-[var(--foreground)] flex items-center gap-2 mb-2">
            <Package size={16} className="text-[var(--primary)]" />
            Customer &amp; Delivery
          </h2>
          <p className="text-[var(--foreground)] font-medium">{order.customer_name}</p>
          <p className="text-[var(--foreground-muted)]">{order.customer_email}</p>
          <p className="text-[var(--foreground-muted)]">{order.phone_number}</p>
          <p className="text-[var(--foreground)] pt-1">{order.location}</p>
          {order.custom_delivery_method && (
            <p className="text-xs text-[var(--foreground-muted)] flex items-center gap-1.5 pt-1">
              <Truck size={14} />
              Courier: {order.custom_delivery_method}
            </p>
          )}
        </div>

        <div className="bg-[var(--background-card)] rounded-2xl border border-[var(--border)] p-5 space-y-2 text-sm">
          <h2 className="font-semibold text-[var(--foreground)] flex items-center gap-2 mb-2">
            <CreditCard size={16} className="text-[var(--primary)]" />
            Payment &amp; Totals
          </h2>
          <div className="flex justify-between">
            <span className="text-[var(--foreground-muted)]">Method</span>
            <span className="text-[var(--foreground)]">{order.payment_method || 'Manual'}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--foreground-muted)]">Payment Status</span>
            <span className="inline-flex items-center gap-1 font-medium text-[var(--foreground)]">
              {order.payment_status === 'paid' && (
                <CheckCircle2 size={14} className="text-green-600" />
              )}
              {order.payment_status}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--foreground-muted)]">Total</span>
            <span className="font-bold text-[var(--primary)] tabular-nums">
              {formatCurrencyAmount(order.total_amount, currencyCode)}
            </span>
          </div>
          {order.proof_of_payment_url && (
            <a
              href={order.proof_of_payment_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[var(--primary)] hover:underline pt-1"
            >
              View Payment Proof
              <ExternalLink size={12} />
            </a>
          )}
          {order.payment_note && (
            <p className="text-xs text-[var(--foreground-muted)] bg-[var(--background-secondary)] rounded-lg p-2">
              {order.payment_note}
            </p>
          )}
        </div>
      </div>

      <div className="bg-[var(--background-card)] rounded-2xl border border-[var(--border)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--border)] bg-[var(--background-secondary)] font-semibold text-sm text-[var(--foreground)]">
          Items ({order.items?.length || 0})
        </div>
        <div className="divide-y divide-[var(--border)]">
          {(order.items || []).map((item, i) => (
            <div key={i} className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm">
              <div>
                <p className="font-medium text-[var(--foreground)]">{item.product_name}</p>
                <p className="text-xs text-[var(--foreground-muted)]">Qty: {item.quantity}</p>
              </div>
              <div className="text-right tabular-nums">
                <p className="font-semibold text-[var(--foreground)]">
                  {formatCurrencyAmount(item.total_price, currencyCode)}
                </p>
                <p className="text-xs text-[var(--foreground-muted)]">
                  {formatCurrencyAmount(item.unit_price, currencyCode)} each
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-[var(--background-card)] rounded-2xl border border-[var(--border)] p-5 space-y-4"
      >
        <h2 className="font-semibold text-[var(--foreground)]">Fulfillment &amp; Admin Notes</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="text-[var(--foreground-muted)] block mb-1">Order Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[var(--foreground)]"
            >
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            <span className="text-[var(--foreground-muted)] block mb-1">Tracking Number</span>
            <input
              type="text"
              value={trackingNumber}
              onChange={(e) => setTrackingNumber(e.target.value)}
              placeholder="e.g. DHL-123456"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[var(--foreground)]"
            />
          </label>
        </div>

        <label className="block text-sm">
          <span className="text-[var(--foreground-muted)] block mb-1">Tracking Notes</span>
          <input
            type="text"
            value={trackingNotes}
            onChange={(e) => setTrackingNotes(e.target.value)}
            placeholder="Dispatch or courier notes"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[var(--foreground)]"
          />
        </label>

        <label className="block text-sm">
          <span className="text-[var(--foreground-muted)] block mb-1">Admin Notes</span>
          <textarea
            rows={3}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            placeholder="Internal notes or status history reason"
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-[var(--foreground)]"
          />
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white text-sm font-medium disabled:opacity-50"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
