import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDb } from '@/lib/db';
import {
  createPaymentAttempt,
  findPaymentAttemptByIdempotencyKey,
  PaymentFlowKey,
  PaymentProviderKey,
} from '@/lib/payments/ledger';
import { initiateOneKhusaPayment, OneKhusaFlow } from '@/lib/payments/onekhusa';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      orderId,
      provider,
      paymentKind = 'full',
      oneKhusaFlow = 'hosted',
      connectorId = null,
      phoneNumber = null,
    } = body;

    const providerKey = provider as PaymentProviderKey;
    const flow: OneKhusaFlow = oneKhusaFlow === 'direct_push' ? 'direct_push' : 'hosted';

    if (!orderId || (providerKey !== 'paychangu' && providerKey !== 'onekhusa')) {
      return NextResponse.json({ error: 'Valid orderId and provider are required' }, { status: 400 });
    }

    if (providerKey === 'onekhusa' && flow === 'direct_push' && !connectorId) {
      return NextResponse.json(
        { error: 'connectorId is required for OneKhusa direct_push flow' },
        { status: 400 }
      );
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
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'https://spectrumcosmo.shop').replace(/\/$/, '');
    const currency = order.currency || 'MWK';
    const resolvedFlow: PaymentFlowKey = providerKey === 'onekhusa' ? flow : 'hosted';
    const idempotencyKey = `${providerKey}:${order.id}:${paymentKind}:${resolvedFlow}:${txRef}`;

    const existingAttempt = await findPaymentAttemptByIdempotencyKey(idempotencyKey);
    if (existingAttempt) {
      return NextResponse.json({
        attemptId: existingAttempt.id,
        txRef: existingAttempt.tx_ref,
        checkoutUrl: existingAttempt.checkout_url,
        tan: existingAttempt.tan,
        flow: existingAttempt.flow,
        amount: Number(existingAttempt.amount),
        currency: existingAttempt.currency,
        replayed: true,
      });
    }

    let checkoutUrl: string | null = null;
    let providerReference: string | null = null;
    let tan: string | null = null;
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
      const targetPhone = phoneNumber || order.phone_number;

      const okResult = await initiateOneKhusaPayment({
        flow,
        reference: txRef,
        amount: chargeAmount,
        currency,
        phoneNumber: targetPhone,
        connectorId,
        callbackUrl: `${appUrl}/api/webhooks/onekhusa`,
        returnUrl: `${appUrl}/checkout/payment?orderId=${order.id}&tx_ref=${txRef}&status=success`,
        cancelUrl: `${appUrl}/checkout/payment?orderId=${order.id}&tx_ref=${txRef}&status=failed`,
        description: `SpectrumCosmo Order #${order.order_number} (${paymentKind})`,
        idempotencyKey,
      });

      checkoutUrl = okResult.checkoutUrl;
      providerReference = okResult.providerReference;
      tan = okResult.tan;
      rawInit = okResult.rawResponse;
    }

    await sql`UPDATE orders SET tx_ref = ${txRef} WHERE id = ${order.id}::uuid`;

    const attempt = await createPaymentAttempt({
      orderId: order.id,
      txRef,
      provider: providerKey,
      flow: resolvedFlow,
      paymentKind,
      amount: chargeAmount,
      currency,
      checkoutUrl,
      providerReference,
      tan,
      idempotencyKey,
      rawInitResponse: rawInit,
    });

    return NextResponse.json({
      attemptId: attempt.id,
      txRef,
      checkoutUrl,
      tan,
      flow: resolvedFlow,
      amount: chargeAmount,
      currency,
    });
  } catch (err) {
    const details = (err as any)?.details;
    console.error('Payment initiate error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to initiate payment', details },
      { status: 502 }
    );
  }
}
