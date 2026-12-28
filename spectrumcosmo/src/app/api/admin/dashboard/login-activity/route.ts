import { NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { queryMany } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const loginActivities = await queryMany`
      SELECT
        endpoint,
        method,
        status,
        response_time_ms,
        created_at as timestamp,
        ip_address,
        user_agent
      FROM api_logs
      WHERE endpoint = '/api/auth/login'
      ORDER BY created_at DESC
      LIMIT 50
    `;

    return NextResponse.json(loginActivities);
  } catch (err) {
    console.error('Login activity error:', err);
    return NextResponse.json([]);
  }
}
