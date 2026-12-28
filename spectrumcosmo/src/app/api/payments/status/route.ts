import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orderId = (searchParams.get('orderId') || '').trim();
    const txRef = (searchParams.get('tx_ref') || searchParams.get('txRef') || '').trim();

    if (!orderId && !txRef) {
      return NextResponse.json(
        { error: 'Provide orderId or tx_ref' },
        { status: 400 }
      );
    }

    if (orderId && !UUID_REGEX.test(orderId)) {
      return NextResponse.json(
        { error: 'Invalid orderId format' },
        { status: 400 }
      );
    }

    const sql = getDb();

    const orders = orderId
      ? await sql`
          SELECT
            id,
            order_number,
            status,
            payment_status,
            payment_method,
            total_amount,
            currency,
            tx_ref,
            paid_at,
            expires_at
          FROM orders
          WHERE id = ${orderId}::uuid
          LIMIT 1
        `
      : await sql`
          SELECT
            id,
            order_number,
            status,
            payment_status,
            payment_method,
            total_amount,
            currency,
            tx_ref,
            paid_at,
            expires_at
          FROM orders
          WHERE tx_ref = ${txRef}
          LIMIT 1
        `;

    const order = orders[0];
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const attempts = txRef
      ? await sql`
          SELECT
            id,
            tx_ref,
            provider,
            flow,
            payment_kind,
            amount,
            currency,
            status,
            provider_reference,
            tan,
            checkout_url,
            verified_at,
            created_at,
            updated_at
          FROM payment_attempts
          WHERE order_id = ${order.id}::uuid
            AND tx_ref = ${txRef}
          ORDER BY created_at DESC
          LIMIT 5
        `
      : await sql`
          SELECT
            id,
            tx_ref,
            provider,
            flow,
            payment_kind,
            amount,
            currency,
            status,
            provider_reference,
            tan,
            checkout_url,
            verified_at,
            created_at,
            updated_at
          FROM payment_attempts
          WHERE order_id = ${order.id}::uuid
          ORDER BY created_at DESC
          LIMIT 5
        `;

    const latestAttempt = attempts[0] ?? null;
    const terminalStatuses = new Set(['paid', 'failed', 'reversed', 'refunded', 'expired']);
    const isTerminal =
      terminalStatuses.has(String(order.payment_status || '').toLowerCase()) ||
      (latestAttempt
        ? terminalStatuses.has(String(latestAttempt.status || '').toLowerCase())
        : false);

    return NextResponse.json(
      {
        order: {
          id: order.id,
          orderNumber: order.order_number,
          status: order.status,
          paymentStatus: order.payment_status,
          paymentMethod: order.payment_method,
          totalAmount: Number(order.total_amount),
          currency: order.currency,
          txRef: order.tx_ref,
          paidAt: order.paid_at,
          expiresAt: order.expires_at,
        },
        latestAttempt: latestAttempt
          ? {
              id: latestAttempt.id,
              txRef: latestAttempt.tx_ref,
              provider: latestAttempt.provider,
              flow: latestAttempt.flow,
              paymentKind: latestAttempt.payment_kind,
              amount: Number(latestAttempt.amount),
              currency: latestAttempt.currency,
              status: latestAttempt.status,
              providerReference: latestAttempt.provider_reference,
              tan: latestAttempt.tan,
              checkoutUrl: latestAttempt.checkout_url,
              verifiedAt: latestAttempt.verified_at,
              createdAt: latestAttempt.created_at,
              updatedAt: latestAttempt.updated_at,
            }
          : null,
        attempts,
        isTerminal,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (err) {
    console.error('Payment status poll error:', err);
    return NextResponse.json(
      { error: 'Failed to load payment status' },
      { status: 500 }
    );
  }
}
