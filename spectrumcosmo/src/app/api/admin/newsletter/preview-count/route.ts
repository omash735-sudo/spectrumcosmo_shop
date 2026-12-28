// app/api/admin/newsletter/preview-count/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { audience, topicFilters, frequencyFilter, promotionsFilter } = body;

    const sql = getDb();

    // Get total confirmed subscribers
    const [totalResult] = await sql`
      SELECT COUNT(*) as total FROM subscribers WHERE status = 'confirmed'
    `;

    let count = 0;

    if (audience === 'all') {
      const [result] = await sql`
        SELECT COUNT(*) as count FROM subscribers WHERE status = 'confirmed'
      `;
      count = Number(result?.count) || 0;
    } else if (audience === 'active') {
      const [result] = await sql`
        SELECT COUNT(*) as count FROM subscribers
        WHERE status = 'confirmed' AND confirmed_at > NOW() - INTERVAL '90 days'
      `;
      count = Number(result?.count) || 0;
    } else if (audience === 'segment') {
      const topics: string[] = Array.isArray(topicFilters) ? topicFilters : [];
      const hasTopics = topics.length > 0;
      const hasFrequency = typeof frequencyFilter === 'string' && frequencyFilter.length > 0;
      const hasPromotions = typeof promotionsFilter === 'boolean';

      const [result] = await sql`
        SELECT COUNT(*) as count
        FROM subscribers
        WHERE status = 'confirmed'
          AND (
            ${!hasTopics}
            OR EXISTS (
              SELECT 1
              FROM unnest(${topics}::text[]) AS topic
              WHERE COALESCE(preferences->>'topics', '') ILIKE ('%' || topic || '%')
            )
          )
          AND (
            ${!hasFrequency}
            OR preferences->>'frequency' = ${frequencyFilter ?? null}
          )
          AND (
            ${!hasPromotions}
            OR (preferences->>'promotions')::boolean = ${promotionsFilter ?? null}
          )
      `;
      count = Number(result?.count) || 0;
    }

    return NextResponse.json({
      count,
      total: Number(totalResult?.total) || 0,
    });
  } catch (error) {
    console.error('Preview count error:', error);
    return NextResponse.json({ error: 'Failed to get count' }, { status: 500 });
  }
}
