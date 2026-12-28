import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

// GET published FAQs for the storefront
export async function GET() {
  try {
    const sql = getDb();
    const faqs = await sql`
      SELECT id, question, answer, is_answered, is_published, answered_at, created_at
      FROM faqs
      WHERE is_published = true AND is_answered = true
      ORDER BY answered_at DESC NULLS LAST, created_at DESC
    `;
    return NextResponse.json(faqs);
  } catch (err) {
    console.error('GET /api/faqs error:', err);
    return NextResponse.json({ error: 'Failed to fetch FAQs' }, { status: 500 });
  }
}

// POST a customer FAQ question for admin review
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const question = typeof body?.question === 'string' ? body.question.trim() : '';

    if (!question) {
      return NextResponse.json({ error: 'Question is required' }, { status: 400 });
    }

    const sql = getDb();
    const [created] = await sql`
      INSERT INTO faqs (question, answer, is_published, is_answered)
      VALUES (${question}, '', false, false)
      RETURNING id, question, is_published, is_answered, created_at
    `;

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    console.error('POST /api/faqs error:', err);
    return NextResponse.json({ error: 'Failed to submit question' }, { status: 500 });
  }
}
