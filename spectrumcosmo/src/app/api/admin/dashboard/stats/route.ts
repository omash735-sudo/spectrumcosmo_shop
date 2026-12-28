// app/api/admin/dashboard/stats/route.ts
import { NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    // Today's stats
    const [todayStats] = await sql`
      SELECT
        COALESCE(SUM(total_amount), 0) as revenue,
        COUNT(*) as orders
      FROM orders
      WHERE created_at >= ${today.toISOString()}
        AND status != 'cancelled'
    `;

    // Yesterday's stats
    const [yesterdayStats] = await sql`
      SELECT
        COALESCE(SUM(total_amount), 0) as revenue,
        COUNT(*) as orders
      FROM orders
      WHERE created_at >= ${yesterday.toISOString()}
        AND created_at < ${today.toISOString()}
        AND status != 'cancelled'
    `;

    // Lifetime stats
    const [lifetimeStats] = await sql`
      SELECT
        COALESCE(SUM(total_amount), 0) as revenue,
        COUNT(*) as orders,
        COALESCE(AVG(total_amount), 0) as avg_order
      FROM orders
      WHERE status != 'cancelled'
    `;

    // Unique visitors today
    const [uniqueVisitors] = await sql`
      SELECT COUNT(DISTINCT session_id) as count
      FROM analytics_events
      WHERE event_type = 'page_view'
        AND created_at >= ${today.toISOString()}
    `;

    // Active users today
    const [activeUsers] = await sql`
      SELECT COUNT(DISTINCT session_id) as count
      FROM active_users
      WHERE last_seen >= ${today.toISOString()}
    `;

    // Active carts (30 min window)
    const [activeCarts] = await sql`
      SELECT COUNT(DISTINCT session_id) as count
      FROM active_users
      WHERE last_seen >= NOW() - INTERVAL '30 minutes'
    `;

    // Failed logins last hour
    const oneHourAgo = new Date();
    oneHourAgo.setHours(oneHourAgo.getHours() - 1);

    const [failedLogins] = await sql`
      SELECT COUNT(*) as count
      FROM api_logs
      WHERE endpoint = '/api/auth/login'
        AND status >= 400
        AND created_at >= ${oneHourAgo.toISOString()}
    `;

    // Avg API response time
    const [avgResponse] = await sql`
      SELECT AVG(response_time_ms) as avg_ms
      FROM api_logs
      WHERE created_at >= ${today.toISOString()}
        AND response_time_ms IS NOT NULL
    `;

    // Calculate growth rates
    const yesterdayRevenue = Number(yesterdayStats?.revenue || 0);
    const todayRevenue = Number(todayStats?.revenue || 0);
    const yesterdayOrders = Number(yesterdayStats?.orders || 0);
    const todayOrders = Number(todayStats?.orders || 0);

    const revenueGrowth = yesterdayRevenue > 0
      ? Number((((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100).toFixed(1))
      : 0;

    const ordersGrowth = yesterdayOrders > 0
      ? Number((((todayOrders - yesterdayOrders) / yesterdayOrders) * 100).toFixed(1))
      : 0;

    const totalSessions = Number(uniqueVisitors?.count || 0);
    const conversionRate = totalSessions > 0
      ? Number((todayOrders / totalSessions).toFixed(4))
      : 0;

    const totalActiveCarts = Number(activeCarts?.count || 0);

    return NextResponse.json({
      revenue_today: todayRevenue,
      orders_today: todayOrders,
      active_users_today: Number(activeUsers?.count || 0),
      abandoned_carts: 0,
      active_carts: totalActiveCarts,
      avg_api_response_ms: Math.round(Number(avgResponse?.avg_ms || 0)),
      failed_logins_last_hour: Number(failedLogins?.count || 0),
      revenue_growth: revenueGrowth,
      orders_growth: ordersGrowth,
      total_revenue_lifetime: Number(lifetimeStats?.revenue || 0),
      total_orders_lifetime: Number(lifetimeStats?.orders || 0),
      avg_order_value_lifetime: Number(lifetimeStats?.avg_order || 0),
      unique_visitors_today: totalSessions,
      conversion_rate: conversionRate,
    });
  } catch (err) {
    console.error('Dashboard stats error:', err);
    return NextResponse.json({
      revenue_today: 0,
      orders_today: 0,
      active_users_today: 0,
      abandoned_carts: 0,
      active_carts: 0,
      avg_api_response_ms: 0,
      failed_logins_last_hour: 0,
      revenue_growth: 0,
      orders_growth: 0,
      total_revenue_lifetime: 0,
      total_orders_lifetime: 0,
      avg_order_value_lifetime: 0,
      unique_visitors_today: 0,
      conversion_rate: 0,
    });
  }
}
