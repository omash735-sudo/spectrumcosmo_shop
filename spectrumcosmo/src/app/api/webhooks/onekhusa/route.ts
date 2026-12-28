import { NextRequest, NextResponse } from 'next/server';
import { withTransaction } from '@/lib/db';
import { settlePaymentWebhook } from '@/lib/payments/ledger';
import { verifyOneKhusaWebhookSignature } from '@/lib/payments/onekhusa';

type NormalizedEvent = 'paid' | 'failed' | 'reversed' | 'pending';

function classifyOneKhusaEvent(eventHeader: string, payload: any): NormalizedEvent {
  const txObj = payload?.Transaction ?? payload?.transaction ?? payload?.data ?? payload ?? {};
  const rawEvent = String(
    eventHeader ||
      payload?.Webhook?.event_code ||
      payload?.event_code ||
      payload?.event ||
      txObj?.status ||
      ''
  ).toLowerCase();

  if (
    rawEvent.includes('reversed') ||
    rawEvent.includes('reversal') ||
    rawEvent === 'r'
  ) {
    return 'reversed';
  }
  if (
    rawEvent.includes('success') ||
    rawEvent === 'paid' ||
    rawEvent === 'completed' ||
    rawEvent === 's100'
  ) {
    return 'paid';
  }
  if (
    rawEvent.includes('failed') ||
    rawEvent.includes('fail') ||
    rawEvent.includes('expired') ||
    rawEvent.includes('declined')
  ) {
    return 'failed';
  }
  return 'pending';
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signatureHeader =
    req.headers.get('x-onekhusa-webhook-signature') ||
    req.headers.get('x-onekhusa-signature') ||
    req.headers.get('signature');

  const signatureValid = verifyOneKhusaWebhookSignature(
    rawBody,
    signatureHeader,
    process.env.ONEKHUSA_WEBHOOK_SECRET
  );

  if (!signatureValid) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const eventHeader = req.headers.get('x-onekhusa-webhook-event') || '';
  const txObj = payload?.Transaction ?? payload?.transaction ?? payload?.data ?? payload ?? {};

  const txRef = String(
    txObj?.sourceReference ||
      txObj?.source_reference ||
      txObj?.reference ||
      txObj?.tx_ref ||
      ''
  ).trim();

  if (!txRef) {
    return NextResponse.json({ error: 'Missing transaction reference' }, { status: 400 });
  }

  const normalizedEvent = classifyOneKhusaEvent(eventHeader, payload);
  const providerReference = String(
    txObj?.transactionReference ||
      txObj?.transaction_reference ||
      txObj?.id ||
      ''
  ) || null;

  const eventKey = `onekhusa:${txRef}:${normalizedEvent}:${providerReference || eventHeader || 'evt'}`;

  if (normalizedEvent === 'reversed') {
    const reversalResult = await withTransaction(async (tx) => {
      const eventInsert = await tx.query(
        `INSERT INTO payment_webhook_events (provider, event_key, tx_ref, signature_valid, payload)
         VALUES ('onekhusa', $1, $2, true, $3::jsonb)
         ON CONFLICT (event_key) DO NOTHING
         RETURNING id`,
        [eventKey, txRef, JSON.stringify(payload)]
      );

      if (eventInsert.rows.length === 0) {
        return { duplicate: true, reversed: false };
      }

      const attemptRes = await tx.query(
        `SELECT id, order_id
         FROM payment_attempts
         WHERE tx_ref = $1 AND provider = 'onekhusa'
         FOR UPDATE`,
        [txRef]
      );

      if (attemptRes.rows.length === 0) {
        return { duplicate: false, reversed: false, reason: 'ATTEMPT_NOT_FOUND' };
      }

      const attempt = attemptRes.rows[0];

      await tx.query(
        `UPDATE payment_attempts
         SET status = 'refunded',
             provider_reference = COALESCE($2, provider_reference),
             raw_webhook_payload = $3::jsonb,
             updated_at = NOW()
         WHERE id = $1::uuid`,
        [attempt.id, providerReference, JSON.stringify(payload)]
      );

      await tx.query(
        `UPDATE orders
         SET status = 'reversed',
             payment_status = 'reversed'
         WHERE id = $1::uuid`,
        [attempt.order_id]
      );

      return { duplicate: false, reversed: true, orderId: attempt.order_id };
    });

    return NextResponse.json({ received: 'acknowledged', ...reversalResult });
  }

  const paidAmountRaw = txObj?.amount;
  const paidAmount =
    paidAmountRaw !== undefined && paidAmountRaw !== null && paidAmountRaw !== ''
      ? Number(paidAmountRaw)
      : null;

  const result = await settlePaymentWebhook({
    provider: 'onekhusa',
    eventKey,
    txRef,
    providerReference,
    paidAmount: Number.isFinite(paidAmount as number) ? paidAmount : null,
    paidCurrency: txObj?.currency ? String(txObj.currency) : null,
    isPaid: normalizedEvent === 'paid',
    signatureValid: true,
    rawPayload: payload,
  });

  return NextResponse.json({ received: 'acknowledged', event: normalizedEvent, ...result });
}
