import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();
    const body = await req.json();

    const { name, type, logo_url, account_number, branch, instructions } = body;

    if (!name) {
      return NextResponse.json({ error: 'Method name is required' }, { status: 400 });
    }
    if (!type) {
      return NextResponse.json({ error: 'Payment type is required' }, { status: 400 });
    }

    const validTypes = ['mobile_money', 'bank', 'cash', 'card'];
    if (!validTypes.includes(type)) {
      return NextResponse.json({ error: 'Invalid payment type' }, { status: 400 });
    }

    await sql`
      INSERT INTO payment_methods (
        name,
        type,
        logo_url,
        account_number,
        branch,
        instructions,
        is_active,
        created_at,
        updated_at
      )
      VALUES (
        ${name},
        ${type},
        ${logo_url ?? null},
        ${account_number ?? null},
        ${branch ?? null},
        ${instructions ?? null},
        true,
        NOW(),
        NOW()
      )
    `;

    revalidatePath('/admin/payment-methods');
    return NextResponse.json({ success: 'Payment method added successfully' });
  } catch (err) {
    console.error('Failed to create payment method:', err);
    return NextResponse.json({ error: 'Failed to create payment method' }, { status: 500 });
  }
}
