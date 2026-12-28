// app/api/admin/cleanup/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  // Allow both admin cookie session and cron secret
  const admin = await getAdminFromCookies();
  const authHeader = req.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;
  const hasValidCronSecret = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

  if (!admin && !hasValidCronSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const sql = getDb();

  try {
    // Get retention days from settings (default 7 years = 2555 days)
    const [retentionSetting] = await sql`
      SELECT value FROM site_settings WHERE key = 'data_retention_days'
    `;
    const parsedRetention = Number(retentionSetting?.value ?? '2555');
    const retentionDays = Number.isFinite(parsedRetention) && parsedRetention > 0 ? parsedRetention : 2555;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);
    const cutoffIso = cutoffDate.toISOString();

    // Delete soft-deleted users older than cutoff
    const usersResult = await sql`
      DELETE FROM users
      WHERE deleted_at IS NOT NULL AND deleted_at < ${cutoffIso}::timestamptz
      RETURNING id
    `;
    const deletedUsersCount = (usersResult as any[]).length;

    // Delete orphaned orders (no user_id) older than cutoff
    const ordersResult = await sql`
      DELETE FROM orders
      WHERE user_id IS NULL AND created_at < ${cutoffIso}::timestamptz
      RETURNING id
    `;
    const deletedOrdersCount = (ordersResult as any[]).length;

    return NextResponse.json({
      success: true,
      message: `Cleanup completed. Deleted ${deletedUsersCount} users and ${deletedOrdersCount} orphaned orders.`,
      deletedUsers: deletedUsersCount,
      deletedOrders: deletedOrdersCount,
    });
  } catch (err) {
    console.error('Cleanup job failed:', err);
    const errorMessage =
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err instanceof Error
          ? err.message
          : 'Unknown error';
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
