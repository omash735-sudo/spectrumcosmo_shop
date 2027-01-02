import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { getVerifiedUser } from '@/lib/auth';

function normalizePhone(val: string): string {
  return String(val || '').replace(/\D/g, '').replace(/^265/, '');
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getVerifiedUser(req);
    if (auth?.error || !auth?.user?.id) {
      return NextResponse.json({ error: 'Sign in to claim an order.' }, { status: 401 });
    }

    const { orderNumber, contact } = await req.json();
    const ref = String(orderNumber || '').trim().toUpperCase();
    const rawContact = String(contact || '').trim();

    if (!ref || !rawContact) {
      return NextResponse.json(
        { error: 'Order reference and phone number or email are required.' },
        { status: 400 }
      );
    }

    const order = await queryOne<{
      id: string;
      order_number: string;
      user_id: string | null;
      customer_email: string | null;
      phone_number: string | null;
    }>`
      SELECT
        id::text,
        order_number,
        user_id::text,
        customer_email,
        phone_number
      FROM orders
      WHERE UPPER(order_number) = ${ref}
      LIMIT 1
    `;

    if (!order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    const emailMatch =
      rawContact.includes('@') &&
      rawContact.toLowerCase() === String(order.customer_email || '').trim().toLowerCase();

    const phoneDigits = normalizePhone(rawContact);
    const orderDigits = normalizePhone(String(order.phone_number || ''));
    const phoneMatch = phoneDigits.length >= 6 && phoneDigits === orderDigits;

    if (!emailMatch && !phoneMatch) {
      return NextResponse.json(
        { error: 'Contact details do not match this order.' },
        { status: 403 }
      );
    }

    const sessionUserId = String(auth.user.id);
    if (order.user_id && order.user_id !== sessionUserId) {
      return NextResponse.json(
        { error: 'This order is already linked to another account.' },
        { status: 409 }
      );
    }

    await queryOne`
      UPDATE orders
      SET user_id = ${sessionUserId}::uuid
      WHERE id::text = ${order.id}
        AND (user_id IS NULL OR user_id::text = ${sessionUserId})
      RETURNING id::text
    `;

    return NextResponse.json({
      success: true,
      orderId: order.id,
      order_number: order.order_number,
    });
  } catch (err) {
    console.error('Failed to claim order:', err);
    return NextResponse.json({ error: 'Could not claim order.' }, { status: 500 });
  }
}
