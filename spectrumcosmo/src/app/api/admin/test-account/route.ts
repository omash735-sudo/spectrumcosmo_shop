import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// GET – check if test account is enabled
export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();
    const [setting] = await sql`
      SELECT value FROM site_settings WHERE key = 'test_account_enabled'
    `;

    const [testUser] = await sql`
      SELECT id, name, email FROM users WHERE is_test_account = true LIMIT 1
    `;

    return NextResponse.json({
      enabled: setting?.value === 'true',
      testUser: testUser || null,
    });
  } catch (err) {
    console.error('Failed to fetch test account status:', err);
    return NextResponse.json({ error: 'Failed to load test account status' }, { status: 500 });
  }
}

// POST – toggle kill switch
export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { enabled } = await req.json();
    const sql = getDb();

    await sql`
      INSERT INTO site_settings (key, value, updated_at)
      VALUES ('test_account_enabled', ${enabled ? 'true' : 'false'}, NOW())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
    `;

    return NextResponse.json({ success: true, enabled: Boolean(enabled) });
  } catch (err) {
    console.error('Failed to update test account toggle:', err);
    return NextResponse.json({ error: 'Failed to update test account setting' }, { status: 500 });
  }
}
