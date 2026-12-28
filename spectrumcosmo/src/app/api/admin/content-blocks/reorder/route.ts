import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const orderedIds = Array.isArray(body?.orderedIds) ? body.orderedIds : null;
    if (!orderedIds) {
      return NextResponse.json({ error: 'orderedIds array required' }, { status: 400 });
    }

    const sql = getDb();

    for (let i = 0; i < orderedIds.length; i++) {
      await sql`
        UPDATE content_blocks SET display_order = ${i} WHERE id = ${orderedIds[i]}
      `;
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Failed to reorder content blocks:', err);
    return NextResponse.json({ error: 'Failed to reorder content blocks' }, { status: 500 });
  }
}
