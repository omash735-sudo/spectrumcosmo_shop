import { NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  return NextResponse.json({
    rate_limiting: true,
    sql_injection: true,
    xss: true,
    csrf: true,
    auto_blocking: true,
    admin_route_protection: true,
    file_upload_validation: true,
    last_updated: new Date().toISOString(),
  });
}
