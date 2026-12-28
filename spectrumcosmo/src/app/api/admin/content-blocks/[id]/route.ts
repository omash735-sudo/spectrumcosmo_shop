import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) return unauthorized();

  const { id } = await params;
  const sql = getDb();
  const [block] = await sql`SELECT * FROM content_blocks WHERE id = ${id}`;
  if (!block) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json(block);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) return unauthorized();

  const { id } = await params;
  const { type, title, description, content, is_active, display_order } = await req.json();
  const sql = getDb();

  const serializedContent = content !== undefined ? JSON.stringify(content) : null;

  await sql`
    UPDATE content_blocks
    SET
      type = COALESCE(${type ?? null}, type),
      title = COALESCE(${title ?? null}, title),
      description = COALESCE(${description ?? null}, description),
      content = COALESCE(${serializedContent}::jsonb, content),
      is_active = COALESCE(${is_active ?? null}, is_active),
      display_order = COALESCE(${display_order ?? null}, display_order),
      updated_at = NOW()
    WHERE id = ${id}
  `;
  return NextResponse.json({ success: true });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) return unauthorized();

  const { id } = await params;
  const sql = getDb();
  await sql`DELETE FROM content_blocks WHERE id = ${id}`;
  return NextResponse.json({ success: true });
}
