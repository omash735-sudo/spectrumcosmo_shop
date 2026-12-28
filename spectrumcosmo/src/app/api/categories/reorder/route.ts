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
    const { categories } = await req.json();
    if (!Array.isArray(categories)) {
      return NextResponse.json({ error: 'Invalid categories payload' }, { status: 400 });
    }

    const db = getDb();
    for (const cat of categories) {
      await db`
        UPDATE categories SET sort_order = ${cat.sort_order} WHERE id = ${cat.id}
      `;
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Failed to reorder categories:', err);
    return NextResponse.json({ error: 'Failed to reorder categories' }, { status: 500 });
  }
}
