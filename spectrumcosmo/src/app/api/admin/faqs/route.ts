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

// GET all FAQs (admin view)
export async function GET() {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const sql = getDb();
    const faqs = await sql`
      SELECT * FROM faqs ORDER BY created_at DESC
    `;
    return NextResponse.json(faqs);
  } catch (err) {
    console.error('GET /api/admin/faqs error:', err);
    return NextResponse.json({ error: 'Failed to fetch FAQs' }, { status: 500 });
  }
}

// POST - admin adds or answers FAQ
export async function POST(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const { id, question, answer, is_published } = await req.json();
    const sql = getDb();

    if (id) {
      const [updated] = await sql`
        UPDATE faqs
        SET
          answer = ${answer},
          is_answered = true,
          answered_at = NOW(),
          is_published = ${Boolean(is_published)},
          updated_at = NOW()
        WHERE id = ${id}
        RETURNING id
      `;

      if (!updated) {
        return NextResponse.json({ error: 'FAQ not found' }, { status: 404 });
      }
    } else {
      if (!question?.trim() || !answer?.trim()) {
        return NextResponse.json({ error: 'Question and answer are required' }, { status: 400 });
      }

      await sql`
        INSERT INTO faqs (question, answer, is_published, is_answered, answered_at)
        VALUES (${question.trim()}, ${answer.trim()}, ${is_published ?? true}, true, NOW())
      `;
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('POST /api/admin/faqs error:', err);
    return NextResponse.json({ error: 'Failed to save FAQ' }, { status: 500 });
  }
}

// DELETE - remove FAQ
export async function DELETE(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const id = new URL(req.url).searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'ID required' }, { status: 400 });
    }

    const sql = getDb();
    const [deleted] = await sql`
      DELETE FROM faqs
      WHERE id = ${id}
      RETURNING id
    `;

    if (!deleted) {
      return NextResponse.json({ error: 'FAQ not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/admin/faqs error:', err);
    return NextResponse.json({ error: 'Failed to delete FAQ' }, { status: 500 });
  }
}
