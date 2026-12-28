// app/api/admin/dashboard/active-users/route.ts
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

interface ActiveUserRow {
  session_id: string;
  user_id: string | null;
  page_url: string;
  user_agent: string;
  ip_address: string;
  device_type: string | null;
  browser: string | null;
  os: string | null;
  visited_at: Date;
  seconds_ago: number;
  user_name: string | null;
  user_email: string | null;
}

export async function GET(req: Request) {
  try {
    const admin = await getAdminFromCookies();
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(req.url);
    const timeRangeParam = url.searchParams.get('timeRange') || '15';
    let cutoffMinutes = parseInt(timeRangeParam, 10);

    if (isNaN(cutoffMinutes) || cutoffMinutes < 1) {
      cutoffMinutes = 15;
    } else if (cutoffMinutes > 1440) {
      cutoffMinutes = 1440;
    }

    const cutoffTime = new Date(Date.now() - cutoffMinutes * 60 * 1000);
    const sql = getDb();

    const users = await sql`
      SELECT
        au.session_id,
        au.user_id,
        au.current_page as page_url,
        au.user_agent,
        au.ip_address,
        au.device_type,
        au.browser,
        au.os,
        au.last_seen as visited_at,
        EXTRACT(EPOCH FROM (NOW() - au.last_seen)) as seconds_ago,
        u.name as user_name,
        u.email as user_email
      FROM active_users au
      LEFT JOIN users u ON au.user_id = u.id
      WHERE au.last_seen >= ${cutoffTime.toISOString()}::timestamptz
        AND (u.id IS NULL OR u.is_admin = false)
      ORDER BY au.last_seen DESC
      LIMIT 200
    ` as ActiveUserRow[];

    const uniqueSessions = new Set(users.map((u) => u.session_id));

    const formattedUsers = users.map((user) => ({
      ...user,
      device_type:
        user.device_type === 'mobile'
          ? 'Mobile'
          : user.device_type === 'tablet'
            ? 'Tablet'
            : 'Desktop',
    }));

    return NextResponse.json({
      count: uniqueSessions.size,
      users: formattedUsers,
      cutoff: cutoffTime.toISOString(),
    });
  } catch (err) {
    console.error('[active-users] Error:', err);
    return NextResponse.json(
      { error: 'Failed to fetch active users', count: 0, users: [] },
      { status: 500 }
    );
  }
}
