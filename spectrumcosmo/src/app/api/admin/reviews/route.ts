import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

function sanitizeInput(input: string): string {
  if (!input) return '';
  return input
    .replace(/[<>]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;')
    .replace(/\$/g, '&#36;')
    .trim()
    .slice(0, 2000);
}

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();
    const data = await sql`
      SELECT r.*, u.name as user_name, u.email, u.profile_image as user_image
      FROM reviews r
      LEFT JOIN users u ON r.user_id = u.id
      ORDER BY r.created_at DESC
    `;

    const sanitizedData = (data as any[]).map((review: any) => ({
      ...review,
      review_text: sanitizeInput(review.review_text),
      customer_name: review.customer_name ? sanitizeInput(review.customer_name) : review.customer_name,
    }));

    return NextResponse.json(sanitizedData);
  } catch (err) {
    console.error('Admin reviews GET error:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id, status, review_text, rating, image_url } = await req.json();
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

    const sql = getDb();
    const sanitizedText = review_text ? sanitizeInput(review_text) : undefined;
    const sanitizedImageUrl = image_url ? sanitizeInput(image_url).slice(0, 500) : undefined;
    const sanitizedRating = rating ? parseInt(rating, 10) : undefined;
    const now = new Date().toISOString();

    let approved = null;
    if (status === 'approved') approved = true;
    if (status === 'denied') approved = false;

    await sql`
      UPDATE reviews
      SET
        status = COALESCE(${status || null}, status),
        approved = COALESCE(${approved}, approved),
        review_text = COALESCE(${sanitizedText || null}, review_text),
        rating = COALESCE(${sanitizedRating || null}, rating),
        image_url = COALESCE(${sanitizedImageUrl || null}, image_url),
        updated_at = ${now}
      WHERE id = ${id}
    `;

    const updatedReview = await sql`
      SELECT * FROM reviews WHERE id = ${id}
    `;

    if (!updatedReview || updatedReview.length === 0) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    return NextResponse.json(updatedReview[0]);
  } catch (err) {
    console.error('Admin reviews PATCH error:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const id = new URL(req.url).searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

    const sql = getDb();
    await sql`
      DELETE FROM reviews WHERE id = ${id}
    `;

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Admin reviews DELETE error:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
