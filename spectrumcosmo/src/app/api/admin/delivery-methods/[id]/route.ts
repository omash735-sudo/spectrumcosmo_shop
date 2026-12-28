import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function requireAdminSession() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid delivery method ID' }, { status: 400 });
    }

    const { name, logo_url, price, type, estimated_days, is_active, sort_order } =
      await req.json();

    if (!name || price === undefined || Number.isNaN(Number(price))) {
      return NextResponse.json(
        { error: 'Name and a valid price are required' },
        { status: 400 }
      );
    }

    const sql = getDb();
    const [updated] = await sql`
      UPDATE delivery_methods
      SET
        name = ${name},
        logo_url = ${logo_url || null},
        price = ${Number(price)},
        type = ${type || 'standard'},
        estimated_days = ${estimated_days || null},
        is_active = ${is_active ?? true},
        sort_order = ${sort_order ?? 0}
      WHERE id = ${id}::uuid
      RETURNING id, name, logo_url, price, type, estimated_days, is_active, sort_order
    `;

    if (!updated) {
      return NextResponse.json({ error: 'Delivery method not found' }, { status: 404 });
    }

    return NextResponse.json({
      id: updated.id,
      name: updated.name,
      logo_url: updated.logo_url,
      price: Number(updated.price),
      type: updated.type || 'standard',
      estimated_days: updated.estimated_days,
      is_active: updated.is_active,
      sort_order: Number(updated.sort_order || 0),
    });
  } catch (err) {
    console.error('PUT /api/admin/delivery-methods/[id] error:', err);
    return NextResponse.json({ error: 'Failed to update delivery method' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid delivery method ID' }, { status: 400 });
    }

    const sql = getDb();
    const [deleted] = await sql`
      DELETE FROM delivery_methods
      WHERE id = ${id}::uuid
      RETURNING id
    `;

    if (!deleted) {
      return NextResponse.json({ error: 'Delivery method not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/delivery-methods/[id] error:', err);
    return NextResponse.json({ error: 'Failed to delete delivery method' }, { status: 500 });
  }
}
