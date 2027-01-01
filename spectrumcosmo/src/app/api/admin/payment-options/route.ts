import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();
    const options = await sql`
      SELECT * FROM payment_options
      ORDER BY sort_order ASC, created_at ASC
    `;
    return NextResponse.json(options);
  } catch (err) {
    console.error('GET /api/admin/payment-options error:', err);
    return NextResponse.json({ error: 'Failed to fetch payment options' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { type, name, logo_url, account_number, is_active, sort_order, connector_id } = await req.json();
    if (!name) {
      return NextResponse.json({ error: 'Name is required' }, { status: 400 });
    }
    const sql = getDb();
    const [newOption] = await sql`
      INSERT INTO payment_options (type, name, logo_url, account_number, is_active, sort_order, connector_id, created_at, updated_at)
      VALUES (${type || null}, ${name}, ${logo_url || null}, ${account_number || null}, ${is_active ?? true}, ${sort_order ?? 0}, ${connector_id || null}, NOW(), NOW())
      RETURNING *
    `;
    return NextResponse.json(newOption, { status: 201 });
  } catch (err) {
    console.error('POST /api/admin/payment-options error:', err);
    return NextResponse.json({ error: 'Failed to create payment option' }, { status: 500 });
  }
}
