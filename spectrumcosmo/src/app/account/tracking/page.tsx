'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Loader2, CheckCircle2, Truck, Package, CreditCard, MapPin,
  Hash, Calendar, Clock, Phone, User, ArrowRight, RefreshCw,
  Share2, ShoppingBag, AlertCircle, Wifi, ChevronRight, XCircle,
  Search, Link2
} from 'lucide-react';

type BasicOrder = {
  id: string;
  order_number?: string | null;
  product_name: string;
  product_image?: string;
  status: 'pending' | 'approved' | 'shipped' | 'delivered' | 'declined';
  created_at: string;
  total_amount: number;
  user_id?: string | null;
  receipt_token?: string | null;
};

type TrackingDetails = {
  order_id: string;
  order_number?: string | null;
  user_id?: string | null;
  receipt_token?: string | null;
  customer_name: string;
  customer_email: string;
  phone_number: string;
  order_status: string;
  payment_status?: string;
  total_amount: number;
  payment_method: string;
  paid_at: string | null;
  order_placed_at: string;
  product_name: string;
  unit_price: number;
  quantity: number;
  delivery_status: string | null;
  tracking_number: string | null;
  delivery_notes: string | null;
  delivery_address: string | null;
  delivery_created_at: string | null;
  delivery_method_name: string | null;
  delivery_logo: string | null;
  payment_type: string | null;
  payment_provider: string | null;
  payment_account: string | null;
  estimated_delivery_from?: string;
  estimated_delivery_to?: string;
  courier_phone?: string;
  courier_name?: string;
};

const statusSteps = [
  { key: 'placed', label: 'Order Placed', icon: Package },
  { key: 'confirmed', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'processing', label: 'Processing', icon: RefreshCw },
  { key: 'shipped', label: 'Shipped', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: CheckCircle2 },
];

function getStepIndex(status: string): number {
  switch (status) {
    case 'pending': return 0;
    case 'approved': return 2;
    case 'shipped': return 3;
    case 'delivered': return 4;
    default: return 0;
  }
}

function formatOrderNumber(order: { id: string; order_number?: string | null }): string {
  if (order.order_number && order.order_number !== 'null') {
    return order.order_number;
  }
  return `#${order.id.slice(-8).toUpperCase()}`;
}

export default function TrackingPage() {
  const [orders, setOrders] = useState<BasicOrder[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<BasicOrder | null>(null);
  const [trackingDetails, setTrackingDetails] = useState<TrackingDetails | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Guest lookup state
  const [lookupRef, setLookupRef] = useState('');
  const [lookupContact, setLookupContact] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Claim state
  const [claiming, setClaiming] = useState(false);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoadingOrders(true);
    try {
      const res = await fetch('/api/account/orders');
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : Array.isArray(data?.orders) ? data.orders : [];
        setIsAuthenticated(true);
        setOrders(list);
        if (list.length > 0) {
          setSelectedOrder((prev) => prev ?? list[0]);
        }
      } else {
        setIsAuthenticated(false);
        setOrders([]);
      }
    } catch {
      setIsAuthenticated(false);
    } finally {
      setLoadingOrders(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const refParam = params.get('ref') || params.get('order') || '';
      if (refParam) setLookupRef(refParam.toUpperCase());
    }
  }, [loadOrders]);

  const fetchTrackingDetails = useCallback(async (orderId: string) => {
    setLoadingDetails(true);
    setDetailsError(null);
    try {
      const res = await fetch(`/api/account/orders/${orderId}/tracking`);
      if (res.ok) {
        const data = await res.json();
        setTrackingDetails(data);
      } else if (res.status === 404) {
        setDetailsError('Order not found.');
      } else if (res.status === 401 || res.status === 403) {
        setDetailsError('Use the Guest Order Lookup above with your order reference and phone/email.');
      } else {
        setDetailsError('Failed to load tracking details.');
      }
    } catch {
      setDetailsError('Network error. Please try again.');
    } finally {
      setLoadingDetails(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedOrder) return;
    fetchTrackingDetails(selectedOrder.id);
  }, [selectedOrder, fetchTrackingDetails]);

  useEffect(() => {
    if (!selectedOrder || !isAuthenticated) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        fetchTrackingDetails(selectedOrder.id);
      }
    };
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchTrackingDetails(selectedOrder.id);
      }
    }, 60000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [selectedOrder, isAuthenticated, fetchTrackingDetails]);

  const handleGuestLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setClaimMessage(null);
    setClaimError(null);

    const ref = lookupRef.trim().toUpperCase();
    const contact = lookupContact.trim();
    if (!ref || !contact) {
      setLookupError('Enter your order reference (SPC-...) and phone number or email.');
      return;
    }

    setLookupLoading(true);
    try {
      const res = await fetch(
        `/api/orders/lookup?ref=${encodeURIComponent(ref)}&contact=${encodeURIComponent(contact)}`
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLookupError(data?.error || 'Could not find a matching order.');
        return;
      }

      const found: TrackingDetails = data.order || data;
      setTrackingDetails(found);
      setDetailsError(null);
      setSelectedOrder({
        id: found.order_id,
        order_number: found.order_number || ref,
        product_name: found.product_name || 'Spectrum Cosmo Order',
        status: (found.order_status as BasicOrder['status']) || 'pending',
        created_at: found.order_placed_at || new Date().toISOString(),
        total_amount: Number(found.total_amount ?? 0),
        user_id: found.user_id ?? null,
        receipt_token: found.receipt_token ?? null,
      });
    } catch {
      setLookupError('Network error while looking up your order.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleClaimOrder = async () => {
    if (!trackingDetails) return;
    setClaiming(true);
    setClaimMessage(null);
    setClaimError(null);

    const orderNumber = formatOrderNumber({
      id: trackingDetails.order_id,
      order_number: trackingDetails.order_number,
    });
    const contact = lookupContact.trim() || trackingDetails.phone_number || trackingDetails.customer_email;

    try {
      const res = await fetch('/api/orders/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, contact }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setClaimError(data?.error || 'Could not claim this order.');
        return;
      }
      setClaimMessage(`Order ${orderNumber} is now linked to your account.`);
      await loadOrders();
    } catch {
      setClaimError('Network error while claiming order.');
    } finally {
      setClaiming(false);
    }
  };

  const stepIndex = trackingDetails ? getStepIndex(trackingDetails.order_status) : -1;
  const isDeclined = trackingDetails?.order_status === 'declined';
  const progressPercentage = stepIndex >= 0 ? (stepIndex / (statusSteps.length - 1)) * 100 : 0;
  const canClaimOrder =
    isAuthenticated &&
    trackingDetails &&
    !trackingDetails.user_id;

  const paymentHref = trackingDetails
    ? `/checkout/payment?orderId=${encodeURIComponent(trackingDetails.order_id)}${
        trackingDetails.receipt_token ? `&token=${encodeURIComponent(trackingDetails.receipt_token)}` : ''
      }`
    : null;

  if (loadingOrders) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="animate-spin text-[var(--primary)] w-8 h-8 sm:w-10 sm:h-10 mx-auto mb-3" />
          <p className="text-[var(--foreground-muted)] text-sm sm:text-base">Loading orders...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 md:py-12">
        {/* Header */}
        <div className="manga-bg hero-manga rounded-xl sm:rounded-2xl overflow-hidden mb-6 sm:mb-8">
          <div className="relative z-10 text-center p-6 sm:p-8 md:p-10 bg-[var(--background-card)]/95">
            <div className="inline-flex items-center gap-2 bg-[var(--primary)]/10 px-3 py-1 rounded-full mb-3">
              <Truck size={14} className="text-[var(--primary)]" />
              <span className="text-xs font-medium text-[var(--primary)]">Blantyre & Lilongwe Delivery</span>
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-[var(--foreground)]">Track Your Order</h1>
            <p className="text-[var(--foreground-muted)] text-sm sm:text-base mt-2 max-w-xl mx-auto">
              Look up any guest order with your <strong>SPC-...</strong> code, or view orders linked to your account.
            </p>
          </div>
        </div>

        {/* Guest Lookup Bar */}
        <form
          onSubmit={handleGuestLookup}
          className="bg-[var(--background-card)] rounded-xl sm:rounded-2xl border border-[var(--border)] p-4 sm:p-5 mb-6 sm:mb-8 shadow-sm"
        >
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={lookupRef}
              onChange={(e) => setLookupRef(e.target.value)}
              placeholder="Order ref (e.g. SPC-20270102-0001)"
              className="px-3.5 py-2.5 rounded-xl bg-[var(--background-secondary)] border border-[var(--border)] text-sm text-[var(--foreground)]"
            />
            <input
              type="text"
              value={lookupContact}
              onChange={(e) => setLookupContact(e.target.value)}
              placeholder="Phone (088/099) or email used at checkout"
              className="px-3.5 py-2.5 rounded-xl bg-[var(--background-secondary)] border border-[var(--border)] text-sm text-[var(--foreground)]"
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--primary)] text-white text-sm font-semibold hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              {lookupLoading ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
              Find Order
            </button>
          </div>
          {lookupError && <p className="text-xs sm:text-sm text-red-500 mt-2.5">{lookupError}</p>}
        </form>

        <div className="grid lg:grid-cols-3 gap-6 sm:gap-8">
          {/* Account Orders Sidebar */}
          <div className="lg:col-span-1">
            <div className="bg-[var(--background-card)] rounded-xl sm:rounded-2xl shadow-lg border border-[var(--border)] overflow-hidden sticky top-24">
              <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-[var(--border)] bg-[var(--background-secondary)]">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-[var(--foreground)] text-sm sm:text-base">My Orders</h2>
                  <span className="text-xs text-[var(--foreground-muted)]">{orders.length} orders</span>
                </div>
              </div>
              <div className="divide-y divide-[var(--border)] max-h-[480px] overflow-y-auto">
                {orders.length === 0 ? (
                  <div className="p-6 text-center">
                    <div className="w-12 h-12 bg-[var(--background-secondary)] rounded-full flex items-center justify-center mx-auto mb-3">
                      <Package size={22} className="text-[var(--foreground-muted)]/50" />
                    </div>
                    <p className="text-[var(--foreground-muted)] text-sm">
                      {isAuthenticated ? 'No linked orders yet.' : 'Signed out — use Guest Lookup above.'}
                    </p>
                    <Link href="/products" className="inline-block mt-3 text-[var(--primary)] text-sm hover:underline">
                      Browse Anime Gear →
                    </Link>
                  </div>
                ) : (
                  orders.map((order) => (
                    <button
                      key={order.id}
                      onClick={() => setSelectedOrder(order)}
                      className={`w-full text-left p-3 sm:p-4 transition-all duration-200 group ${
                        selectedOrder?.id === order.id
                          ? 'bg-[var(--primary)]/10 border-l-4 border-l-[var(--primary)]'
                          : 'hover:bg-[var(--background-secondary)]'
                      }`}
                    >
                      <div className="flex gap-3">
                        <div className="w-10 h-10 sm:w-12 sm:h-12 bg-[var(--background-secondary)] rounded-xl overflow-hidden flex-shrink-0">
                          {order.product_image ? (
                            <Image src={order.product_image} alt={order.product_name} width={48} height={48} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Package size={16} className="text-[var(--foreground-muted)]" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-[var(--foreground)] text-xs sm:text-sm line-clamp-1">{order.product_name}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[10px] sm:text-xs font-mono text-[var(--foreground-muted)]">
                              {formatOrderNumber(order)}
                            </span>
                            <span className="text-[10px] sm:text-xs text-[var(--foreground-muted)]">
                              · {new Date(order.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-[10px] sm:text-xs text-[var(--foreground-muted)] mt-1">
                            MWK {Number(order.total_amount ?? 0).toLocaleString()}
                          </p>
                        </div>
                        <ChevronRight size={14} className="text-[var(--foreground-muted)] mt-2" />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Tracking Details Panel */}
          <div className="lg:col-span-2">
            <div className="bg-[var(--background-card)] rounded-xl sm:rounded-2xl shadow-lg border border-[var(--border)] overflow-hidden">
              {!trackingDetails && !loadingDetails ? (
                <div className="text-center py-14 px-4">
                  <div className="w-16 h-16 bg-[var(--background-secondary)] rounded-full flex items-center justify-center mx-auto mb-4">
                    <Package size={30} className="text-[var(--foreground-muted)]/50" />
                  </div>
                  <p className="text-[var(--foreground-muted)] text-sm">
                    {detailsError || 'Enter an order reference above or select an order from your list.'}
                  </p>
                </div>
              ) : loadingDetails ? (
                <div className="flex justify-center py-14">
                  <Loader2 className="animate-spin text-[var(--primary)] w-8 h-8" />
                </div>
              ) : isDeclined && trackingDetails ? (
                <div className="text-center py-14 px-4">
                  <XCircle size={32} className="text-red-500 mx-auto mb-3" />
                  <h3 className="text-lg font-semibold text-[var(--foreground)] mb-1">Order Declined</h3>
                  <p className="text-[var(--foreground-muted)] text-sm">This order could not be processed.</p>
                </div>
              ) : trackingDetails ? (
                <>
                  <div className="p-4 sm:p-6 border-b border-[var(--border)] bg-[var(--background-secondary)]">
                    <div className="flex flex-wrap justify-between items-start gap-3">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Package size={14} className="text-[var(--primary)]" />
                          <span className="text-xs sm:text-sm font-mono text-[var(--foreground-muted)]">
                            {formatOrderNumber({ id: trackingDetails.order_id, order_number: trackingDetails.order_number })}
                          </span>
                        </div>
                        <h2 className="text-base sm:text-xl font-bold text-[var(--foreground)]">{trackingDetails.product_name}</h2>
                        <p className="text-xs sm:text-sm text-[var(--foreground-muted)] mt-1">Qty: {trackingDetails.quantity}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {canClaimOrder && (
                          <button
                            type="button"
                            onClick={handleClaimOrder}
                            disabled={claiming}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs sm:text-sm font-medium hover:bg-[var(--primary-hover)] disabled:opacity-60"
                          >
                            {claiming ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}
                            Claim to Account
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => fetchTrackingDetails(trackingDetails.order_id)}
                          className="p-2 text-[var(--foreground-muted)] hover:text-[var(--primary)] rounded-lg hover:bg-[var(--primary)]/10"
                          aria-label="Refresh tracking"
                        >
                          <RefreshCw size={16} />
                        </button>
                      </div>
                    </div>
                    {claimMessage && <p className="text-xs text-green-600 mt-2">{claimMessage}</p>}
                    {claimError && <p className="text-xs text-red-500 mt-2">{claimError}</p>}
                  </div>

                  {/* Progress Bar */}
                  <div className="px-4 sm:px-6 pt-5 sm:pt-6">
                    <div className="h-2 bg-[var(--background-secondary)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[var(--primary)] rounded-full transition-all duration-500"
                        style={{ width: `${progressPercentage}%` }}
                      />
                    </div>
                    <div className="flex justify-between mt-2">
                      {statusSteps.map((step, idx) => {
                        const Icon = step.icon;
                        const isCompleted = idx <= stepIndex;
                        return (
                          <div key={step.key} className="text-center -mt-2">
                            <div
                              className={`w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center mx-auto ${
                                isCompleted ? 'bg-[var(--primary)] text-white' : 'bg-[var(--background-secondary)] text-[var(--foreground-muted)]'
                              }`}
                            >
                              <Icon size={12} />
                            </div>
                            <p className={`text-[10px] sm:text-xs mt-1 ${isCompleted ? 'text-[var(--primary)] font-medium' : 'text-[var(--foreground-muted)]'}`}>
                              {step.label}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Details Grid */}
                  <div className="p-4 sm:p-6">
                    <div className="grid md:grid-cols-2 gap-4 sm:gap-6">
                      <div className="bg-[var(--background-secondary)] rounded-xl p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <Truck size={14} className="text-[var(--primary)]" />
                          <h3 className="font-semibold text-[var(--foreground)] text-sm">Delivery Information</h3>
                        </div>
                        <div className="space-y-2.5 text-xs sm:text-sm">
                          {trackingDetails.delivery_address && (
                            <div className="flex gap-2">
                              <MapPin size={13} className="text-[var(--foreground-muted)] mt-0.5 flex-shrink-0" />
                              <p className="text-[var(--foreground-muted)]">{trackingDetails.delivery_address}</p>
                            </div>
                          )}
                          {trackingDetails.tracking_number && (
                            <div className="flex gap-2">
                              <Hash size={13} className="text-[var(--foreground-muted)] mt-0.5 flex-shrink-0" />
                              <p className="font-mono text-[var(--foreground)]">{trackingDetails.tracking_number}</p>
                            </div>
                          )}
                          {trackingDetails.courier_name && (
                            <div className="flex gap-2">
                              <User size={13} className="text-[var(--foreground-muted)] mt-0.5 flex-shrink-0" />
                              <p className="text-[var(--foreground)]">{trackingDetails.courier_name}</p>
                            </div>
                          )}
                          {trackingDetails.courier_phone && (
                            <div className="flex gap-2">
                              <Phone size={13} className="text-[var(--foreground-muted)] mt-0.5 flex-shrink-0" />
                              <a href={`tel:${trackingDetails.courier_phone}`} className="text-[var(--primary)] hover:underline">
                                {trackingDetails.courier_phone}
                              </a>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="bg-[var(--background-secondary)] rounded-xl p-4">
                        <div className="flex items-center gap-2 mb-3">
                          <CreditCard size={14} className="text-[var(--primary)]" />
                          <h3 className="font-semibold text-[var(--foreground)] text-sm">Payment Information</h3>
                        </div>
                        <div className="space-y-2.5 text-xs sm:text-sm">
                          <div className="flex justify-between">
                            <span className="text-[var(--foreground-muted)]">Method</span>
                            <span className="text-[var(--foreground)]">
                              {trackingDetails.payment_provider || trackingDetails.payment_method || 'Manual / Mobile Money'}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[var(--foreground-muted)]">Total</span>
                            <span className="font-bold text-[var(--primary)]">
                              MWK {Number(trackingDetails.total_amount ?? 0).toLocaleString()}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-[var(--foreground-muted)]">Status</span>
                            <span className="font-medium text-[var(--foreground)]">
                              {trackingDetails.paid_at ? 'Paid' : trackingDetails.payment_status || 'Pending'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="mt-6 flex flex-wrap gap-3 pt-4 border-t border-[var(--border)]">
                      {!trackingDetails.paid_at && paymentHref && (
                        <Link
                          href={paymentHref}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--primary)] text-white rounded-lg text-xs sm:text-sm font-semibold hover:bg-[var(--primary-hover)]"
                        >
                          Complete Payment
                          <ArrowRight size={14} />
                        </Link>
                      )}
                      <Link
                        href="/products"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--background-secondary)] text-[var(--foreground)] rounded-lg text-xs sm:text-sm font-medium hover:bg-[var(--border)]"
                      >
                        <ShoppingBag size={14} />
                        Shop More
                      </Link>
                      <a
                        href="https://wa.me/265893160202"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2 border border-[var(--border)] rounded-lg text-xs sm:text-sm font-medium text-[var(--foreground)] hover:bg-[var(--background-secondary)]"
                      >
                        <Phone size={14} />
                        WhatsApp Support
                      </a>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[var(--border)] text-[11px] text-[var(--foreground-muted)] flex flex-wrap justify-between gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} />
                        Placed: {new Date(trackingDetails.order_placed_at).toLocaleString()}
                      </span>
                      {isAuthenticated && (
                        <span className="inline-flex items-center gap-1 text-green-600">
                          <Wifi size={12} />
                          Syncs on tab focus
                        </span>
                      )}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
