// app/api/admin/alert-settings/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) return unauthorized();

  try {
    const sql = getDb();
    const settings = await sql`
      SELECT email, receive_low_stock, receive_critical, receive_out_of_stock
      FROM admin_alert_settings
      ORDER BY email
    `;

    return NextResponse.json({ success: true, data: settings });
  } catch (err: any) {
    console.error('Failed to fetch alert settings:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) return unauthorized();

  try {
    const body = await req.json();
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';

    if (!email) {
      return NextResponse.json({ error: 'Email required' }, { status: 400 });
    }

    const receiveLowStock = body.receive_low_stock ?? true;
    const receiveCritical = body.receive_critical ?? true;
    const receiveOutOfStock = body.receive_out_of_stock ?? true;

    const sql = getDb();
    await sql`
      INSERT INTO admin_alert_settings (
        email,
        receive_low_stock,
        receive_critical,
        receive_out_of_stock
      )
      VALUES (
        ${email},
        ${receiveLowStock},
        ${receiveCritical},
        ${receiveOutOfStock}
      )
      ON CONFLICT (email) DO UPDATE SET
        receive_low_stock = EXCLUDED.receive_low_stock,
        receive_critical = EXCLUDED.receive_critical,
        receive_out_of_stock = EXCLUDED.receive_out_of_stock,
        updated_at = NOW()
    `;

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Failed to update alert settings:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) return unauthorized();

  try {
    const url = new URL(req.url);
    const email = url.searchParams.get('email')?.trim().toLowerCase();

    if (!email) {
      return NextResponse.json({ error: 'Email required' }, { status: 400 });
    }

    const sql = getDb();
    await sql`DELETE FROM admin_alert_settings WHERE email = ${email}`;

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Failed to delete alert setting:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
