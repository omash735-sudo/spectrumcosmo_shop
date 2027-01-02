import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { queryOne, queryAsArray } from '@/lib/db';
import { getVerifiedUser } from '@/lib/auth';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function timingSafeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await params;
    if (!UUID_REGEX.test(orderId)) {
      return NextResponse.json({ error: 'Invalid orderId format' }, { status: 400 });
    }

    const token = (req.nextUrl.searchParams.get('token') || '').trim();

    const order = await queryOne<{
      id: string;
      user_id: string | null;
      receipt_token: string | null;
      customer_name: string;
      customer_email: string;
      phone_number: string;
      subtotal: number | null;
      shipping_cost: number | null;
      discount_amount: number | null;
      total_amount: number;
      currency: string;
      status: string;
      payment_status: string;
      payment_method: string;
      payment_provider_id: string | null;
      proof_of_payment_url: string | null;
      payment_note: string | null;
      promo_code: string | null;
      referral_code: string | null;
      delivery_method: string | null;
      created_at: string;
      expires_at: string;
      provider_name: string | null;
      provider_type: string | null;
      provider_category: string | null;
      account_name: string | null;
      account_number: string | null;
      branch: string | null;
      instructions: string | null;
    }>`
      SELECT
        o.id::text,
        o.user_id::text,
        o.receipt_token,
        o.customer_name,
        o.customer_email,
        o.phone_number,
        o.subtotal,
        o.shipping_cost,
        o.discount_amount,
        o.total_amount,
        o.currency,
        o.status,
        o.payment_status,
        o.payment_method,
        o.payment_provider_id,
        o.proof_of_payment_url,
        o.payment_note,
        o.promo_code,
        o.referral_code,
        o.delivery_method,
        o.created_at,
        o.expires_at,
        p.name AS provider_name,
        p.type AS provider_type,
        p.category AS provider_category,
        p.account_name,
        p.account_number,
        p.branch,
        p.instructions
      FROM orders o
      LEFT JOIN payment_providers p ON p.id = o.payment_provider_id
      WHERE o.id = ${orderId}::uuid
      LIMIT 1
    `;

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    let isAuthorized = false;
    if (token && order.receipt_token && timingSafeEquals(token, order.receipt_token)) {
      isAuthorized = true;
    }
    if (!isAuthorized) {
      try {
        const auth = await getVerifiedUser(req);
        if (!auth?.error && auth?.user?.id && order.user_id === String(auth.user.id)) {
          isAuthorized = true;
        }
      } catch {
        // Ignore auth check failures
      }
    }

    if (!isAuthorized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const items = await queryAsArray<{
      id: number;
      product_name: string;
      quantity: number;
      unit_price: number;
      subtotal: number;
      custom_details: string | null;
    }>`
      SELECT
        id,
        product_name,
        quantity,
        unit_price_usd AS unit_price,
        subtotal_usd AS subtotal,
        custom_details
      FROM order_items
      WHERE order_id = ${orderId}::uuid
    `.catch(() => []);

    const confirmations = await queryAsArray<any>`
      SELECT id, submitted_at, status, transaction_reference, note
      FROM payment_confirmation
      WHERE order_id = ${orderId}::uuid
      ORDER BY submitted_at DESC
    `.catch(() => []);

    const totalAmount = Number(order.total_amount ?? 0);

    return NextResponse.json(
      {
        order: {
          id: order.id,
          customer_name: order.customer_name,
          customer_email: order.customer_email,
          customer_phone: order.phone_number,
          subtotal: Number(order.subtotal ?? 0),
          shipping_cost: Number(order.shipping_cost ?? 0),
          discount_amount: Number(order.discount_amount ?? 0),
          total_amount: totalAmount,
          payment_status: order.payment_status,
          payment_method: order.payment_method,
          status: order.status,
          promo_code: order.promo_code,
          referral_code: order.referral_code,
          delivery_method: order.delivery_method,
          created_at: order.created_at,
          expires_at: order.expires_at,
          currency: order.currency || 'MWK',
          display_amount: totalAmount,
          receiving_currency: 'MWK',
          receiving_amount: totalAmount,
        },
        provider: order.provider_name
          ? {
              name: order.provider_name,
              type: order.provider_type,
              category: order.provider_category,
              account_name: order.account_name,
              account_number: order.account_number,
              branch: order.branch,
              instructions: order.instructions,
              logo_url: null,
            }
          : null,
        existing_proof: order.proof_of_payment_url,
        existing_note: order.payment_note,
        existing_transaction_ref: null,
        items: items.map((item) => ({
          id: String(item.id),
          product_name: item.product_name,
          quantity: item.quantity,
          unit_price: Number(item.unit_price ?? 0),
          total_price: Number(item.subtotal ?? 0),
          image_url: '',
          custom_details: item.custom_details,
        })),
        confirmations,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('GET /api/orders/[orderId]/payment error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
