import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const {
      badge,
      title,
      detail,
      href,
      google_form_link,
      starts_at,
      ends_at,
      active,
    } = body ?? {};

    const client = getDb();

    const [updated] = await client`
      UPDATE site_events SET
        badge = ${badge ?? null},
        title = ${title ?? null},
        detail = ${detail ?? null},
        href = ${href ?? null},
        google_form_link = ${google_form_link ?? null},
        starts_at = ${starts_at || null},
        ends_at = ${ends_at || null},
        active = ${active ?? true},
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING id
    `;

    if (!updated) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating event:', error);
    return NextResponse.json(
      { error: 'Failed to update event' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const client = getDb();

    const [deleted] = await client`
      DELETE FROM site_events 
      WHERE id = ${id}
      RETURNING id
    `;

    if (!deleted) {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting event:', error);
    return NextResponse.json(
      { error: 'Failed to delete event' },
      { status: 500 }
    );
  }
}
