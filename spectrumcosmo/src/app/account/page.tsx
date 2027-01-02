'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  ShoppingBag,
  Heart,
  MapPin,
  PackageSearch,
  ChevronRight,
  CheckCircle,
  Truck,
  Clock,
  User,
  Settings,
  Calendar,
  ArrowRight,
  TrendingUp,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface OrderItemSummary {
  product_name?: string
}

interface OrderSummary {
  id: string | number
  order_number?: string | null
  status: string
  created_at: string
  checkout_currency?: string | null
  currency?: string | null
  checkout_amount?: number | string | null
  total_amount?: number | string | null
  mwk_amount?: number | string | null
  items?: OrderItemSummary[]
}

interface AccountUser {
  id?: string | number
  name?: string | null
  email?: string | null
  wishlist_count?: number
  addresses_count?: number
}

const STATUS_CONFIG: Record<string, { label: string; icon: LucideIcon; color: string; bg: string }> = {
  pending: { label: 'Pending', icon: Clock, color: 'text-yellow-700 dark:text-yellow-400', bg: 'bg-yellow-50 dark:bg-yellow-950/30' },
  processing: { label: 'Processing', icon: PackageSearch, color: 'text-blue-700 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/30' },
  shipped: { label: 'Shipped', icon: Truck, color: 'text-purple-700 dark:text-purple-400', bg: 'bg-purple-50 dark:bg-purple-950/30' },
  delivered: { label: 'Delivered', icon: CheckCircle, color: 'text-green-700 dark:text-green-400', bg: 'bg-green-50 dark:bg-green-950/30' },
  cancelled: { label: 'Cancelled', icon: Clock, color: 'text-red-700 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-950/30' },
  declined: { label: 'Declined', icon: Clock, color: 'text-red-700 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-950/30' },
}

function formatOrderNumber(order: OrderSummary): string {
  if (order.order_number && order.order_number !== 'null') {
    return order.order_number
  }
  const idStr = order.id ? String(order.id) : ''
  return `#${idStr.slice(-8).toUpperCase()}`
}

function parseAmount(amount: unknown): number {
  if (typeof amount === 'number') return Number.isFinite(amount) ? amount : 0
  if (typeof amount === 'string') {
    const cleaned = amount.replace(/[^0-9.-]/g, '')
    const parsed = parseFloat(cleaned)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  return 0
}

function formatCurrency(amount: number, currency: string = 'MWK'): string {
  if (currency === 'MWK') {
    return `MWK ${amount.toLocaleString()}`
  }
  return `${currency} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatOrderDate(dateStr: string): string {
  const date = new Date(dateStr)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function AccountOverview() {
  const [orders, setOrders] = useState<OrderSummary[]>([])
  const [wishlistCount, setWishlistCount] = useState(0)
  const [addressesCount, setAddressesCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<AccountUser | null>(null)

  useEffect(() => {
    let active = true

    async function loadOverview() {
      setLoading(true)
      try {
        const userRes = await fetch('/api/auth/me', { cache: 'no-store' })
        if (!userRes.ok) {
          if (active) setUser(null)
          return
        }

        const userData = await userRes.json()
        const currentUser: AccountUser | null = userData?.user ?? null
        if (!active) return
        setUser(currentUser)
        if (!currentUser) return

        // Prefer counts from /api/auth/me when available to avoid extra round-trips on mobile
        if (typeof currentUser.wishlist_count === 'number') {
          setWishlistCount(currentUser.wishlist_count)
        }
        if (typeof currentUser.addresses_count === 'number') {
          setAddressesCount(currentUser.addresses_count)
        }

        const ordersRes = await fetch('/api/account/orders', { cache: 'no-store' })
        if (!active) return
        if (ordersRes.ok) {
          const ordersData = await ordersRes.json()
          setOrders(Array.isArray(ordersData) ? ordersData : ordersData?.orders ?? [])
        }

        // Only fetch secondary counts if /api/auth/me didn't already supply them
        const needsWishlist = typeof currentUser.wishlist_count !== 'number'
        const needsAddresses = typeof currentUser.addresses_count !== 'number'

        if (needsWishlist || needsAddresses) {
          const [wishlistRes, addressesRes] = await Promise.all([
            needsWishlist ? fetch('/api/account/wishlist', { cache: 'no-store' }) : Promise.resolve(null),
            needsAddresses ? fetch('/api/account/addresses', { cache: 'no-store' }) : Promise.resolve(null),
          ])
          if (!active) return

          if (wishlistRes?.ok) {
            const wishlistData = await wishlistRes.json()
            const list = Array.isArray(wishlistData) ? wishlistData : wishlistData?.items ?? []
            setWishlistCount(list.length)
          }
          if (addressesRes?.ok) {
            const addressesData = await addressesRes.json()
            const list = Array.isArray(addressesData) ? addressesData : addressesData?.addresses ?? []
            setAddressesCount(list.length)
          }
        }
      } catch (error) {
        console.error('Failed to load overview data', error)
      } finally {
        if (active) setLoading(false)
      }
    }

    loadOverview()
    return () => {
      active = false
    }
  }, [])

  const recentOrders = orders.slice(0, 3)
  const activeOrdersCount = orders.filter(
    (o) => o.status === 'shipped' || o.status === 'processing' || o.status === 'pending'
  ).length

  const totalSpent = orders.reduce((sum, o) => {
    return sum + parseAmount(o.mwk_amount ?? o.total_amount)
  }, 0)

  if (loading) {
    return (
      <div className="space-y-5 sm:space-y-6 animate-pulse" data-onboarding="account">
        <div className="h-28 sm:h-32 rounded-xl sm:rounded-2xl bg-[var(--background-secondary)] border border-[var(--border)]" />
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          <div className="h-24 rounded-xl bg-[var(--background-secondary)] border border-[var(--border)]" />
          <div className="h-24 rounded-xl bg-[var(--background-secondary)] border border-[var(--border)]" />
          <div className="h-24 rounded-xl bg-[var(--background-secondary)] border border-[var(--border)]" />
        </div>
        <div className="h-48 rounded-2xl bg-[var(--background-secondary)] border border-[var(--border)]" />
      </div>
    )
  }

  return (
    <div className="space-y-5 sm:space-y-6 md:space-y-8" data-onboarding="account">
      {/* Hero Header */}
      <div className="rounded-xl sm:rounded-2xl overflow-hidden border border-[var(--border)] bg-[var(--primary)] p-5 sm:p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <span className="inline-flex items-center bg-white/15 px-2.5 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold text-white mb-2">
              Welcome Back
            </span>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-white">
              Hello, {user?.name || user?.email?.split('@')[0] || 'Guest'}
            </h1>
            <p className="text-white/75 text-xs sm:text-sm mt-1">
              Blantyre &amp; Lilongwe orders, saved items, and account settings
            </p>
          </div>
          <div className="bg-white/15 rounded-lg sm:rounded-xl px-3.5 sm:px-4 py-2 text-left md:text-center shrink-0">
            <p className="text-lg sm:text-2xl font-bold text-white">{formatCurrency(totalSpent, 'MWK')}</p>
            <p className="text-[10px] sm:text-xs text-white/75">Lifetime Spent (MWK)</p>
          </div>
        </div>
      </div>

      {/* 3 Core Stat Cards (active orders merged into Orders) */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Link
          href="/account/orders"
          className="group bg-[var(--background-card)] rounded-xl p-3.5 sm:p-5 border border-[var(--border)] hover:border-[var(--primary)]/40 transition"
        >
          <div className="flex items-center justify-between mb-2">
            <div className="w-9 h-9 sm:w-11 sm:h-11 bg-[var(--primary)]/10 rounded-xl flex items-center justify-center">
              <ShoppingBag size={18} className="text-[var(--primary)]" />
            </div>
            {activeOrdersCount > 0 && (
              <span className="text-[10px] sm:text-xs font-semibold px-2 py-0.5 rounded-full bg-[var(--primary)]/10 text-[var(--primary)]">
                {activeOrdersCount} active
              </span>
            )}
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[var(--foreground)]">{orders.length}</p>
          <p className="text-[11px] sm:text-sm text-[var(--foreground-muted)]">Orders</p>
        </Link>

        <Link
          href="/account/wishlist"
          className="group bg-[var(--background-card)] rounded-xl p-3.5 sm:p-5 border border-[var(--border)] hover:border-[var(--primary)]/40 transition"
        >
          <div className="w-9 h-9 sm:w-11 sm:h-11 bg-[var(--primary)]/10 rounded-xl flex items-center justify-center mb-2">
            <Heart size={18} className="text-[var(--primary)]" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[var(--foreground)]">{wishlistCount}</p>
          <p className="text-[11px] sm:text-sm text-[var(--foreground-muted)]">Wishlist</p>
        </Link>

        <Link
          href="/account/addresses"
          className="group bg-[var(--background-card)] rounded-xl p-3.5 sm:p-5 border border-[var(--border)] hover:border-[var(--primary)]/40 transition"
        >
          <div className="w-9 h-9 sm:w-11 sm:h-11 bg-[var(--primary)]/10 rounded-xl flex items-center justify-center mb-2">
            <MapPin size={18} className="text-[var(--primary)]" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-[var(--foreground)]">{addressesCount}</p>
          <p className="text-[11px] sm:text-sm text-[var(--foreground-muted)]">Addresses</p>
        </Link>
      </div>

      {/* Recent Orders */}
      <div className="bg-[var(--background-card)] rounded-xl sm:rounded-2xl border border-[var(--border)] overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[var(--border)] bg-[var(--background-secondary)] flex justify-between items-center">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} className="text-[var(--primary)]" />
            <h2 className="font-semibold text-[var(--foreground)] text-sm sm:text-base">Recent Orders</h2>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/account/tracking" className="text-xs sm:text-sm text-[var(--foreground-muted)] hover:text-[var(--foreground)]">
              Track
            </Link>
            <Link href="/account/orders" className="text-xs sm:text-sm text-[var(--primary)] hover:text-[var(--primary-hover)] font-medium flex items-center gap-1">
              View all <ArrowRight size={12} />
            </Link>
          </div>
        </div>

        {recentOrders.length === 0 ? (
          <div className="text-center py-9 sm:py-12 px-4">
            <div className="w-14 h-14 bg-[var(--background-secondary)] rounded-full flex items-center justify-center mx-auto mb-3">
              <ShoppingBag size={24} className="text-[var(--foreground-muted)]" />
            </div>
            <p className="text-[var(--foreground-muted)] text-sm">No orders yet.</p>
            <Link href="/products" className="inline-flex items-center gap-1 mt-3 text-[var(--primary)] hover:text-[var(--primary-hover)] font-medium text-xs sm:text-sm">
              Start Shopping <ArrowRight size={12} />
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {recentOrders.map((order) => {
              const statusConfig = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending
              const StatusIcon = statusConfig.icon
              const currency = order.checkout_currency || order.currency || 'MWK'
              const amount = parseAmount(order.checkout_amount ?? order.total_amount)
              const formattedDate = formatOrderDate(order.created_at)

              return (
                <Link
                  key={order.id}
                  href={`/account/orders/${order.id}`}
                  className="block p-4 sm:p-5 hover:bg-[var(--background-secondary)] transition group"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-xs sm:text-sm font-medium text-[var(--foreground)]">
                          {formatOrderNumber(order)}
                        </p>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-medium ${statusConfig.bg} ${statusConfig.color}`}>
                          <StatusIcon size={10} />
                          {statusConfig.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] sm:text-xs text-[var(--foreground-muted)] mt-1.5">
                        {formattedDate && (
                          <span className="flex items-center gap-1">
                            <Calendar size={11} />
                            {formattedDate}
                          </span>
                        )}
                        <span className="font-medium text-[var(--foreground)]">
                          {formatCurrency(amount, currency)}
                        </span>
                      </div>
                      {order.items && order.items.length > 0 && (
                        <p className="text-[11px] text-[var(--foreground-muted)]/75 mt-1 line-clamp-1">
                          {order.items.map((i) => i.product_name).filter(Boolean).join(', ')}
                        </p>
                      )}
                    </div>
                    <ChevronRight size={16} className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition shrink-0" />
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </div>

      {/* Essential Account Actions */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Link
          href="/account/profile"
          className="group bg-[var(--background-card)] rounded-xl p-4 border border-[var(--border)] hover:border-[var(--primary)]/40 transition flex items-center gap-3"
        >
          <div className="w-10 h-10 bg-[var(--background-secondary)] rounded-xl flex items-center justify-center group-hover:bg-[var(--primary)]/10 transition shrink-0">
            <User size={18} className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-[var(--foreground)] text-sm">Profile</h3>
            <p className="text-[11px] text-[var(--foreground-muted)] truncate">Name &amp; contact info</p>
          </div>
        </Link>

        <Link
          href="/account/settings"
          className="group bg-[var(--background-card)] rounded-xl p-4 border border-[var(--border)] hover:border-[var(--primary)]/40 transition flex items-center gap-3"
        >
          <div className="w-10 h-10 bg-[var(--background-secondary)] rounded-xl flex items-center justify-center group-hover:bg-[var(--primary)]/10 transition shrink-0">
            <Settings size={18} className="text-[var(--foreground-muted)] group-hover:text-[var(--primary)] transition" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-[var(--foreground)] text-sm">Settings</h3>
            <p className="text-[11px] text-[var(--foreground-muted)] truncate">Security &amp; preferences</p>
          </div>
        </Link>
      </div>
    </div>
  )
}
