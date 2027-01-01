import { NextRequest, NextResponse } from 'next/server';
import { queryMany } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const searchParams = req.nextUrl.searchParams;
  const limit = parseInt(searchParams.get('limit') || '0', 10);

  try {
    const blockedIPs =
      limit > 0
        ? await queryMany`
            SELECT 
              id,
              ip_address,
              reason,
              expires_at,
              blocked_by,
              is_manual,
              created_at
            FROM blocked_ips
            WHERE expires_at IS NULL OR expires_at > NOW()
            ORDER BY created_at DESC
            LIMIT ${limit}
          `
        : await queryMany`
            SELECT 
              id,
              ip_address,
              reason,
              expires_at,
              blocked_by,
              is_manual,
              created_at
            FROM blocked_ips
            WHERE expires_at IS NULL OR expires_at > NOW()
            ORDER BY created_at DESC
          `;

    return NextResponse.json(blockedIPs);
  } catch (err) {
    console.error('Failed to fetch blocked IPs:', err);
    return NextResponse.json({ error: 'Failed to fetch blocked IPs' }, { status: 500 });
  }
}
