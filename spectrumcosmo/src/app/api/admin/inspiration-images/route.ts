import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

async function requireAdminSession() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

// GET all inspiration images (admin)
export async function GET() {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const sql = getDb();
    const images = await sql`
      SELECT * FROM inspiration_images
      ORDER BY display_order ASC, created_at DESC
    `;
    return NextResponse.json(images);
  } catch (err) {
    console.error('Failed to fetch inspiration images:', err);
    return NextResponse.json({ error: 'Failed to fetch inspiration images' }, { status: 500 });
  }
}

// POST create new inspiration image
export async function POST(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const { image_url, title, description, display_order, is_active } = await req.json();

    if (!image_url) {
      return NextResponse.json({ error: 'Image URL is required' }, { status: 400 });
    }

    const sql = getDb();

    const [maxOrder] = await sql`SELECT MAX(display_order) as max FROM inspiration_images`;
    const newOrder = display_order ?? Number(maxOrder?.max ?? 0) + 1;

    const [newImage] = await sql`
      INSERT INTO inspiration_images (
        image_url, title, description, display_order, is_active, created_at, updated_at
      )
      VALUES (
        ${image_url},
        ${title || null},
        ${description || null},
        ${newOrder},
        ${is_active ?? true},
        NOW(),
        NOW()
      )
      RETURNING *
    `;

    return NextResponse.json(newImage, { status: 201 });
  } catch (err) {
    console.error('POST /api/admin/inspiration-images error:', err);
    return NextResponse.json({ error: 'Failed to create inspiration image' }, { status: 500 });
  }
}

// PATCH update inspiration image
export async function PATCH(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const { id, image_url, title, description, display_order, is_active } = await req.json();

    if (!id) {
      return NextResponse.json({ error: 'Image id required' }, { status: 400 });
    }

    const sql = getDb();

    const [updated] = await sql`
      UPDATE inspiration_images
      SET
        image_url = COALESCE(${image_url ?? null}, image_url),
        title = COALESCE(${title ?? null}, title),
        description = COALESCE(${description ?? null}, description),
        display_order = COALESCE(${display_order ?? null}, display_order),
        is_active = COALESCE(${is_active ?? null}, is_active),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING id
    `;

    if (!updated) {
      return NextResponse.json({ error: 'Inspiration image not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PATCH /api/admin/inspiration-images error:', err);
    return NextResponse.json({ error: 'Failed to update inspiration image' }, { status: 500 });
  }
}

// DELETE inspiration image
export async function DELETE(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Image id required' }, { status: 400 });
    }

    const sql = getDb();
    const [deleted] = await sql`
      DELETE FROM inspiration_images
      WHERE id = ${id}
      RETURNING id
    `;

    if (!deleted) {
      return NextResponse.json({ error: 'Inspiration image not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/inspiration-images error:', err);
    return NextResponse.json({ error: 'Failed to delete inspiration image' }, { status: 500 });
  }
}

// PUT reorder images
export async function PUT(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const { orderedIds } = await req.json();

    if (!Array.isArray(orderedIds)) {
      return NextResponse.json({ error: 'orderedIds must be an array' }, { status: 400 });
    }

    const sql = getDb();

    for (let i = 0; i < orderedIds.length; i++) {
      await sql`
        UPDATE inspiration_images
        SET display_order = ${i}, updated_at = NOW()
        WHERE id = ${orderedIds[i]}
      `;
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PUT /api/admin/inspiration-images error:', err);
    return NextResponse.json({ error: 'Failed to reorder inspiration images' }, { status: 500 });
  }
}
