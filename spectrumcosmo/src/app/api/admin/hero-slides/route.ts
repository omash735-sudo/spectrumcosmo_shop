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

// GET all slides (admin)
export async function GET() {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const sql = getDb();
    const slides = await sql`
      SELECT * FROM hero_slides
      ORDER BY display_order ASC
    `;
    return NextResponse.json(slides);
  } catch (err) {
    console.error('Failed to fetch hero slides:', err);
    return NextResponse.json({ error: 'Failed to fetch hero slides' }, { status: 500 });
  }
}

// POST create new slide
export async function POST(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const {
      image_url,
      title,
      description,
      button_text,
      button_link,
      autoplay_delay,
      is_active,
    } = await req.json();

    if (!image_url) {
      return NextResponse.json({ error: 'Image URL is required' }, { status: 400 });
    }

    const sql = getDb();

    const [maxOrder] = await sql`SELECT MAX(display_order) as max FROM hero_slides`;
    const newOrder = Number(maxOrder?.max ?? 0) + 1;

    const [newSlide] = await sql`
      INSERT INTO hero_slides (
        image_url, title, description, button_text, button_link,
        display_order, autoplay_delay, is_active, created_at, updated_at
      )
      VALUES (
        ${image_url},
        ${title || null},
        ${description || null},
        ${button_text || null},
        ${button_link || null},
        ${newOrder},
        ${autoplay_delay ?? 5000},
        ${is_active ?? true},
        NOW(),
        NOW()
      )
      RETURNING *
    `;

    return NextResponse.json(newSlide, { status: 201 });
  } catch (err) {
    console.error('POST /api/admin/hero-slides error:', err);
    return NextResponse.json({ error: 'Failed to create hero slide' }, { status: 500 });
  }
}

// PATCH update slide
export async function PATCH(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const {
      id,
      image_url,
      title,
      description,
      button_text,
      button_link,
      display_order,
      autoplay_delay,
      is_active,
    } = await req.json();

    if (!id) {
      return NextResponse.json({ error: 'Slide id required' }, { status: 400 });
    }

    const sql = getDb();

    const [updated] = await sql`
      UPDATE hero_slides
      SET
        image_url = COALESCE(${image_url ?? null}, image_url),
        title = COALESCE(${title ?? null}, title),
        description = COALESCE(${description ?? null}, description),
        button_text = COALESCE(${button_text ?? null}, button_text),
        button_link = COALESCE(${button_link ?? null}, button_link),
        display_order = COALESCE(${display_order ?? null}, display_order),
        autoplay_delay = COALESCE(${autoplay_delay ?? null}, autoplay_delay),
        is_active = COALESCE(${is_active ?? null}, is_active),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING id
    `;

    if (!updated) {
      return NextResponse.json({ error: 'Hero slide not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PATCH /api/admin/hero-slides error:', err);
    return NextResponse.json({ error: 'Failed to update hero slide' }, { status: 500 });
  }
}

// DELETE slide
export async function DELETE(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Slide id required' }, { status: 400 });
    }

    const sql = getDb();
    const [deleted] = await sql`
      DELETE FROM hero_slides
      WHERE id = ${id}
      RETURNING id
    `;

    if (!deleted) {
      return NextResponse.json({ error: 'Hero slide not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/hero-slides error:', err);
    return NextResponse.json({ error: 'Failed to delete hero slide' }, { status: 500 });
  }
}

// PUT reorder slides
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
        UPDATE hero_slides
        SET display_order = ${i}, updated_at = NOW()
        WHERE id = ${orderedIds[i]}
      `;
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PUT /api/admin/hero-slides error:', err);
    return NextResponse.json({ error: 'Failed to reorder hero slides' }, { status: 500 });
  }
}
