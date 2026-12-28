import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDb } from '@/lib/db';
import { createPaymentAttempt, PaymentProviderKey } from '@/lib/payments/ledger';

export async function POST(req: NextRequest) {
  try {
    const { orderId, provider, paymentKind = 'full' } = await req.json();
    const providerKey = provider as PaymentProviderKey;

    if (!orderId || (providerKey !== 'paychangu' && providerKey !== 'onekhusa')) {
      return NextResponse.json({ error: 'Valid orderId and provider are required' }, { status: 400 });
    }

    const sql = getDb();
    const orders = await sql`
      SELECT id, order_number, customer_name, customer_email, phone_number,
             total_amount, currency, payment_status, tx_ref
      FROM orders
      WHERE id = ${String(orderId)}::uuid
      LIMIT 1
    `;
    const order = orders[0];
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (order.payment_status === 'paid') {
      return NextResponse.json({ error: 'Order is already paid' }, { status: 409 });
    }

    const baseAmount = Number(order.total_amount);
    const chargeAmount =
      paymentKind === 'deposit' ? Number((baseAmount * 0.5).toFixed(2)) : baseAmount;

    const txRef = order.tx_ref || `SC-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://spectrumcosmo.shop';
    const currency = order.currency || 'MWK';

    let checkoutUrl: string | null = null;
    let providerReference: string | null = null;
    let rawInit: unknown = null;

    if (providerKey === 'paychangu') {
      const secretKey = process.env.PAYCHANGU_SECRET_KEY;
      if (!secretKey) {
        return NextResponse.json({ error: 'PayChangu is not configured' }, { status: 500 });
      }

      const [firstName, ...rest] = String(order.customer_name || 'Customer').trim().split(/\s+/);
      const res = await fetch('https://api.paychangu.com/payment', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${secretKey}`,
        },
        body: JSON.stringify({
          amount: chargeAmount,
          currency,
          tx_ref: txRef,
          callback_url: `${appUrl}/api/webhooks/paychangu`,
          return_url: `${appUrl}/checkout/payment?orderId=${order.id}&tx_ref=${txRef}`,
          customer: {
            email: order.customer_email,
            first_name: firstName,
            last_name: rest.join(' ') || 'Guest',
          },
          meta: { order_id: order.id, order_number: order.order_number, payment_kind: paymentKind },
        }),
      });

      rawInit = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json({ error: 'PayChangu initiation failed', details: rawInit }, { status: 502 });
      }
      checkoutUrl = (rawInit as any)?.data?.checkout_url ?? null;
      providerReference = (rawInit as any)?.data?.ref_id ?? txRef;
    } else {
      const apiKey = process.env.ONEKHUSA_API_KEY;
      const baseUrl = process.env.ONEKHUSA_API_BASE_URL;
      if (!apiKey || !baseUrl) {
        return NextResponse.json({ error: 'OneKhusa is not configured' }, { status: 500 });
      }

      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/payments/initiate`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          reference: txRef,
          amount: chargeAmount,
          currency,
          phone_number: order.phone_number,
          callback_url: `${appUrl}/api/webhooks/onekhusa`,
          return_url: `${appUrl}/checkout/payment?orderId=${order.id}&tx_ref=${txRef}`,
        }),
      });

      rawInit = await res.json().catch(() => ({}));
      if (!res.ok) {
        return NextResponse.json({ error: 'OneKhusa initiation failed', details: rawInit }, { status: 502 });
      }
      checkoutUrl = (rawInit as any)?.checkout_url ?? (rawInit as any)?.data?.checkout_url ?? null;
      providerReference = (rawInit as any)?.reference ?? (rawInit as any)?.id ?? txRef;
    }

    await sql`UPDATE orders SET tx_ref = ${txRef} WHERE id = ${order.id}::uuid`;

    const attempt = await createPaymentAttempt({
      orderId: order.id,
      txRef,
      provider: providerKey,
      paymentKind,
      amount: chargeAmount,
      currency,
      checkoutUrl,
      providerReference,
      rawInitResponse: rawInit,
    });

    return NextResponse.json({
      attemptId: attempt.id,
      txRef,
      checkoutUrl,
      amount: chargeAmount,
      currency,
    });
  } catch (err) {
    console.error('Payment initiate error:', err);
    return NextResponse.json({ error: 'Failed to initiate payment' }, { status: 500 });
  }
}
