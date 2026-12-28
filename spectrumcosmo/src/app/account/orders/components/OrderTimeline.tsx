'use client';

import { CheckCircle2, Package, Truck, Clock, AlertCircle, XCircle } from 'lucide-react';
import { Order } from '@/lib/types/order';

interface OrderTimelineProps {
  order: Order;
}

const AUTO_PROVIDERS = new Set(['paychangu', 'onekhusa']);

export default function OrderTimeline({ order }: OrderTimelineProps) {
  const isPaid = order.payment_status === 'paid';
  const isAutomated = AUTO_PROVIDERS.has((order.payment_method || '').toLowerCase());
  const isManualReview = order.status === 'awaiting_verification' && !isAutomated;

  if (order.status === 'cancelled') {
    return (
      <div className="border-t border-[var(--border)] pt-4">
        <p className="font-semibold text-xs sm:text-sm mb-2 text-[var(--foreground)]">Order Progress</p>
        <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
          <XCircle size={14} />
          <span>Order Cancelled</span>
        </div>
      </div>
    );
  }

  const steps = [
    { key: 'placed', label: 'Order Placed', icon: Package, completed: true },
    {
      key: 'payment',
      label: isPaid
        ? 'Payment Confirmed'
        : isManualReview
        ? 'Payment Under Review'
        : 'Payment',
      icon: isPaid ? CheckCircle2 : isManualReview ? AlertCircle : Clock,
      completed: isPaid || ['processing', 'shipped', 'delivered'].includes(order.status),
    },
    {
      key: 'processing',
      label: 'Processing',
      icon: Package,
      completed: ['processing', 'shipped', 'delivered'].includes(order.status),
    },
    {
      key: 'shipped',
      label: 'Shipped',
      icon: Truck,
      completed: ['shipped', 'delivered'].includes(order.status),
    },
    {
      key: 'delivered',
      label: 'Delivered',
      icon: CheckCircle2,
      completed: order.status === 'delivered',
    },
  ];

  return (
    <div className="border-t border-[var(--border)] pt-4">
      <p className="font-semibold text-xs sm:text-sm mb-3 text-[var(--foreground)]">Order Progress</p>
      <div className="space-y-2.5">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          const Icon = step.icon;
          return (
            <div key={step.key} className="flex items-center gap-2 sm:gap-3">
              <div className="relative flex items-center">
                <div
                  className={`w-2 h-2 rounded-full ${
                    step.completed ? 'bg-green-500' : 'bg-[var(--border)]'
                  }`}
                />
                {!isLast && (
                  <div
                    className={`absolute top-2 left-[3px] w-0.5 h-4 ${
                      step.completed && steps[idx + 1]?.completed
                        ? 'bg-green-500'
                        : 'bg-[var(--border)]'
                    }`}
                  />
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Icon
                  size={12}
                  className={step.completed ? 'text-green-500' : 'text-[var(--foreground-muted)]'}
                />
                <p
                  className={`text-xs ${
                    step.completed ? 'text-[var(--foreground)]' : 'text-[var(--foreground-muted)]'
                  }`}
                >
                  {step.label}
                </p>
              </div>
              {idx === 0 && order.created_at && (
                <span className="text-[10px] sm:text-xs text-[var(--foreground-muted)] ml-auto">
                  {new Date(order.created_at).toLocaleDateString()}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
