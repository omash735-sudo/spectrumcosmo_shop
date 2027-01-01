import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const sql = getDb();
    const [row] = await sql`SELECT content FROM page_contents WHERE page = 'privacy'`;
    return NextResponse.json(row?.content || {});
  } catch (err) {
    console.error('GET /api/admin/privacy error:', err);
    return NextResponse.json({ error: 'Failed to load privacy content' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const content = await req.json();
    const sql = getDb();
    await sql`
      INSERT INTO page_contents (page, content, updated_at)
      VALUES ('privacy', ${JSON.stringify(content)}::jsonb, NOW())
      ON CONFLICT (page) DO UPDATE SET content = EXCLUDED.content, updated_at = NOW()
    `;
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PUT /api/admin/privacy error:', err);
    return NextResponse.json({ error: 'Failed to update privacy content' }, { status: 500 });
  }
}
