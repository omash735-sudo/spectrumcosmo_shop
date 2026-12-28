import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const searchParams = request.nextUrl.searchParams;
  const parsedLimit = Number.parseInt(searchParams.get('limit') || '15', 10);
  const limit = Number.isNaN(parsedLimit) ? 15 : Math.min(Math.max(parsedLimit, 1), 30);
  const start = performance.now();

  try {
    const sql = getDb();
    const logs = await sql`
      SELECT id, endpoint, method, status, response_time_ms, started_at, ip_address
      FROM api_logs
      ORDER BY started_at DESC
      LIMIT ${limit}
    `;

    const end = performance.now();
    console.log(`API Logs took ${(end - start).toFixed(0)}ms`);

    return NextResponse.json(logs, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Failed to fetch API logs:', err);
    return NextResponse.json([], { status: 500 });
  }
}
