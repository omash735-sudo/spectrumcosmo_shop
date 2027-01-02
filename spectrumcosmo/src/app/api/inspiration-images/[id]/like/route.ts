import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getVerifiedUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await getVerifiedUser(req);
  if (error || !user?.id) {
    return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = String(user.id);

  const { id } = await params;
  const sql = getDb();

  // Check if user already liked
  const [existing] = await sql`
    SELECT id FROM inspiration_likes WHERE image_id = ${id} AND user_id = ${userId}::uuid
  `;

  if (existing) {
    // Unlike
    await sql`DELETE FROM inspiration_likes WHERE image_id = ${id} AND user_id = ${userId}::uuid`;
    await sql`
      UPDATE inspiration_images
      SET like_count = GREATEST(like_count - 1, 0)
      WHERE id = ${id}
    `;
    return NextResponse.json({ liked: false });
  } else {
    // Like
    await sql`
      INSERT INTO inspiration_likes (image_id, user_id)
      VALUES (${id}, ${userId}::uuid)
      ON CONFLICT DO NOTHING
    `;
    await sql`UPDATE inspiration_images SET like_count = like_count + 1 WHERE id = ${id}`;
    return NextResponse.json({ liked: true });
  }
}
