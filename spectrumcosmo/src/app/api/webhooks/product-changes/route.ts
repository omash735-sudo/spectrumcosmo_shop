import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDb, queryAsArray } from '@/lib/db';
import { getVerifiedAdmin } from '@/lib/auth';

function safeSecretMatch(provided: string | null, expected: string | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  try {
    const secret = req.headers.get('x-webhook-secret');
    if (!safeSecretMatch(secret, process.env.PRODUCT_WEBHOOK_SECRET)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    if (!body?.event || !body?.product_id) {
      return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 });
    }

    const sql = getDb();
    await sql`
      INSERT INTO product_change_queue (product_id, event_type, created_at, processed)
      VALUES (${String(body.product_id)}, ${String(body.event)}, NOW(), false)
    `;

    return NextResponse.json({
      success: true,
      queued: true,
      event: body.event,
      product_id: body.product_id,
    });
  } catch (err) {
    console.error('Webhook POST error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const { error } = await getVerifiedAdmin(req);
  if (error) return error;

  const rows = await queryAsArray<{ count: string | number }>`
    SELECT COUNT(*) AS count FROM product_change_queue WHERE processed = false
  `;
  return NextResponse.json({
    pendingSyncCount: rows.length ? Number(rows[0].count) : 0,
  });
}
