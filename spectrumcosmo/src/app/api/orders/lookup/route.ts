import { NextRequest, NextResponse } from 'next/server';
import { queryOne, queryAsArray } from '@/lib/db';

function normalizePhone(val: string): string {
  return String(val || '').replace(/\D/g, '').replace(/^265/, '');
}

export async function GET(req: NextRequest) {
  try {
    const ref = (req.nextUrl.searchParams.get('ref') || '').trim().toUpperCase();
    const contact = (req.nextUrl.searchParams.get('contact') || '').trim();

    if (!ref || !contact) {
      return NextResponse.json(
        { error: 'Order reference and phone number or email are required.' },
        { status: 400 }
      );
    }

    const order = await queryOne<{
      id: string;
      order_number: string | null;
      user_id: string | null;
      receipt_token: string | null;
      customer_name: string;
      customer_email: string | null;
      phone_number: string | null;
      delivery_address: string | null;
      status: string;
      payment_status: string;
      payment_method: string | null;
      total_amount: number;
      paid_at: string | null;
      created_at: string;
    }>`
      SELECT
        id::text,
        order_number,
        user_id::text,
        receipt_token,
        customer_name,
        customer_email,
        phone_number,
        delivery_address,
        status,
        payment_status,
        payment_method,
        total_amount,
        paid_at,
        created_at
      FROM orders
      WHERE UPPER(order_number) = ${ref}
      LIMIT 1
    `;

    if (!order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    const emailMatch =
      contact.includes('@') &&
      contact.toLowerCase() === String(order.customer_email || '').trim().toLowerCase();

    const phoneDigits = normalizePhone(contact);
    const orderDigits = normalizePhone(String(order.phone_number || ''));
    const phoneMatch = phoneDigits.length >= 6 && phoneDigits === orderDigits;

    if (!emailMatch && !phoneMatch) {
      return NextResponse.json(
        { error: 'Contact details do not match this order.' },
        { status: 403 }
      );
    }

    const items = await queryAsArray<{
      product_name: string;
      quantity: number;
      unit_price: number;
    }>`
      SELECT
        product_name,
        quantity,
        unit_price_usd AS unit_price
      FROM order_items
      WHERE order_id = ${order.id}::uuid
    `.catch(() => []);

    const firstItem = items[0];
    const totalQty = items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);

    return NextResponse.json(
      {
        order: {
          order_id: order.id,
          order_number: order.order_number || ref,
          user_id: order.user_id,
          receipt_token: order.receipt_token,
          customer_name: order.customer_name,
          customer_email: order.customer_email || '',
          phone_number: order.phone_number || '',
          order_status: order.status,
          payment_status: order.payment_status,
          payment_method: order.payment_method || 'manual',
          total_amount: Number(order.total_amount ?? 0),
          paid_at: order.paid_at,
          order_placed_at: order.created_at,
          delivery_address: order.delivery_address,
          delivery_status: null,
          tracking_number: null,
          delivery_notes: null,
          delivery_created_at: null,
          delivery_method_name: null,
          delivery_logo: null,
          payment_type: null,
          payment_provider: null,
          payment_account: null,
          product_name:
            items.length > 1
              ? `${firstItem?.product_name || 'Items'} (+${items.length - 1} more)`
              : firstItem?.product_name || 'Spectrum Cosmo Order',
          unit_price: Number(firstItem?.unit_price ?? order.total_amount ?? 0),
          quantity: totalQty || 1,
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('GET /api/orders/lookup error:', err);
    return NextResponse.json({ error: 'Failed to look up order.' }, { status: 500 });
  }
}
