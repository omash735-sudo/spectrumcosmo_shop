// src/app/api/admin/quote-requests/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getDb, queryMany } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || 'pending';

  try {
    const sql = getDb();

    const quotes = await queryMany`
      SELECT 
        qr.id,
        qr.order_id,
        qr.customer_name,
        qr.customer_email,
        qr.customer_phone,
        qr.delivery_location,
        qr.requested_method,
        qr.admin_quote_fee,
        qr.admin_quote_notes,
        qr.status,
        qr.created_at,
        o.total_amount
      FROM quote_requests qr
      LEFT JOIN orders o ON qr.order_id = o.id
      WHERE qr.status = ${status}
      ORDER BY qr.created_at DESC
    `;

    return NextResponse.json(quotes);
  } catch (err) {
    console.error('Error fetching quote requests:', err);
    return NextResponse.json(
      { error: 'Failed to load quote requests' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      order_id,
      customer_name,
      customer_email,
      customer_phone,
      delivery_location,
      requested_method,
    } = body;

    if (!order_id || !customer_name || !customer_email || !delivery_location) {
      return NextResponse.json(
        { error: 'order_id, customer_name, customer_email, and delivery_location are required' },
        { status: 400 }
      );
    }

    const sql = getDb();

    const result = await sql`
      INSERT INTO quote_requests (
        order_id,
        customer_name,
        customer_email,
        customer_phone,
        delivery_location,
        requested_method,
        status,
        created_at,
        updated_at
      ) VALUES (
        ${order_id}::uuid,
        ${customer_name},
        ${customer_email},
        ${customer_phone ?? null},
        ${delivery_location},
        ${requested_method || 'Standard Delivery'},
        'pending',
        NOW(),
        NOW()
      )
      RETURNING *
    `;

    return NextResponse.json(result[0], { status: 201 });
  } catch (err) {
    console.error('Error creating quote request:', err);
    return NextResponse.json(
      { error: 'Failed to create quote request' },
      { status: 500 }
    );
  }
}
