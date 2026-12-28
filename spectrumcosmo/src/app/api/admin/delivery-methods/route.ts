import { NextRequest, NextResponse } from 'next/server';
import { getDb, queryAsArray } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

async function requireAdminSession() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export async function GET() {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const sql = getDb();
    const methods = await queryAsArray`
      SELECT
        id,
        name,
        logo_url,
        price,
        type,
        estimated_days,
        is_active,
        sort_order
      FROM delivery_methods
      ORDER BY sort_order ASC, price ASC
    `;

    const formatted = methods.map((method) => ({
      id: method.id,
      name: method.name,
      logo_url: method.logo_url,
      price: Number(method.price),
      type: method.type || 'standard',
      estimated_days: method.estimated_days,
      is_active: method.is_active === null ? true : method.is_active,
      sort_order: Number(method.sort_order || 0),
    }));

    return NextResponse.json(formatted);
  } catch (err) {
    console.error('GET /api/admin/delivery-methods error:', err);
    return NextResponse.json({ error: 'Failed to fetch delivery methods' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const { name, logo_url, price, type, estimated_days, is_active, sort_order } =
      await req.json();

    if (!name || price === undefined || Number.isNaN(Number(price))) {
      return NextResponse.json(
        { error: 'Name and a valid price are required' },
        { status: 400 }
      );
    }

    const sql = getDb();
    const [newMethod] = await sql`
      INSERT INTO delivery_methods (name, logo_url, price, type, estimated_days, is_active, sort_order)
      VALUES (
        ${name},
        ${logo_url || null},
        ${Number(price)},
        ${type || 'standard'},
        ${estimated_days || null},
        ${is_active ?? true},
        ${sort_order ?? 0}
      )
      RETURNING id, name, logo_url, price, type, estimated_days, is_active, sort_order
    `;

    return NextResponse.json(
      {
        id: newMethod.id,
        name: newMethod.name,
        logo_url: newMethod.logo_url,
        price: Number(newMethod.price),
        type: newMethod.type || 'standard',
        estimated_days: newMethod.estimated_days,
        is_active: newMethod.is_active,
        sort_order: Number(newMethod.sort_order || 0),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('POST /api/admin/delivery-methods error:', err);
    return NextResponse.json({ error: 'Failed to create delivery method' }, { status: 500 });
  }
}
