import crypto from 'crypto';
import { getDb, withTransaction } from '@/lib/db';

export type PaymentProviderKey = 'paychangu' | 'onekhusa';
export type PaymentFlowKey = 'hosted' | 'direct_push';

export async function findPaymentAttemptByIdempotencyKey(idempotencyKey: string) {
  const sql = getDb();
  const rows = await sql`
    SELECT *
    FROM payment_attempts
    WHERE idempotency_key = ${idempotencyKey}
    LIMIT 1
  `;
  return rows[0] ?? null;
}

export async function createPaymentAttempt(params: {
  orderId: string;
  txRef: string;
  provider: PaymentProviderKey;
  flow?: PaymentFlowKey;
  paymentKind?: 'full' | 'deposit' | 'balance';
  amount: number;
  currency: string;
  checkoutUrl?: string | null;
  providerReference?: string | null;
  tan?: string | null;
  idempotencyKey?: string | null;
  rawInitResponse?: unknown;
}) {
  const sql = getDb();
  const rows = await sql`
    INSERT INTO payment_attempts (
      order_id,
      tx_ref,
      provider,
      flow,
      payment_kind,
      amount,
      currency,
      status,
      checkout_url,
      provider_reference,
      tan,
      idempotency_key,
      raw_init_response
    ) VALUES (
      ${params.orderId}::uuid,
      ${params.txRef},
      ${params.provider},
      ${params.flow ?? 'hosted'},
      ${params.paymentKind ?? 'full'},
      ${params.amount},
      ${params.currency},
      'pending',
      ${params.checkoutUrl ?? null},
      ${params.providerReference ?? null},
      ${params.tan ?? null},
      ${params.idempotencyKey ?? null},
      ${JSON.stringify(params.rawInitResponse ?? {})}::jsonb
    )
    ON CONFLICT (idempotency_key) WHERE idempotency_key IS NOT NULL
    DO UPDATE SET updated_at = payment_attempts.updated_at
    RETURNING *
  `;
  return rows[0];
}

export async function settlePaymentWebhook(params: {
  provider: PaymentProviderKey;
  eventKey: string;
  txRef: string;
  providerReference?: string | null;
  paidAmount?: number | null;
  paidCurrency?: string | null;
  isPaid: boolean;
  signatureValid: boolean;
  rawPayload: unknown;
}) {
  return withTransaction(async (tx) => {
    const eventInsert = await tx.query(
      `INSERT INTO payment_webhook_events (provider, event_key, tx_ref, signature_valid, payload)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (event_key) DO NOTHING
       RETURNING id`,
      [params.provider, params.eventKey, params.txRef, params.signatureValid, JSON.stringify(params.rawPayload)]
    );

    if (eventInsert.rows.length === 0) {
      return { duplicate: true, settled: false };
    }

    const attemptRes = await tx.query(
      `SELECT id, order_id, amount, currency, status
       FROM payment_attempts
       WHERE tx_ref = $1 AND provider = $2
       FOR UPDATE`,
      [params.txRef, params.provider]
    );

    if (attemptRes.rows.length === 0) {
      return { duplicate: false, settled: false, reason: 'ATTEMPT_NOT_FOUND' };
    }

    const attempt = attemptRes.rows[0];
    const nextStatus = params.isPaid ? 'paid' : 'failed';

    await tx.query(
      `UPDATE payment_attempts
       SET status = $1,
           provider_reference = COALESCE($2, provider_reference),
           raw_webhook_payload = $3::jsonb,
           verified_at = CASE WHEN $1 = 'paid' THEN NOW() ELSE verified_at END,
           updated_at = NOW()
       WHERE id = $4::uuid`,
      [nextStatus, params.providerReference ?? null, JSON.stringify(params.rawPayload), attempt.id]
    );

    const amountMatches =
      params.paidAmount === null ||
      params.paidAmount === undefined ||
      Math.abs(Number(params.paidAmount) - Number(attempt.amount)) <= 1;

    const currencyMatches =
      !params.paidCurrency ||
      String(params.paidCurrency).toUpperCase() === String(attempt.currency).toUpperCase();

    if (params.isPaid && amountMatches && currencyMatches) {
      await tx.query(
        `UPDATE orders
         SET status = 'paid',
             payment_status = 'paid',
             payment_method = $2,
             paid_at = COALESCE(paid_at, NOW())
         WHERE id = $1::uuid`,
        [attempt.order_id, params.provider]
      );
      return { duplicate: false, settled: true, orderId: attempt.order_id };
    }

    if (params.isPaid && (!amountMatches || !currencyMatches)) {
      await tx.query(
        `UPDATE orders
         SET payment_status = 'review_required'
         WHERE id = $1::uuid AND payment_status <> 'paid'`,
        [attempt.order_id]
      );
      return { duplicate: false, settled: false, reason: 'AMOUNT_OR_CURRENCY_MISMATCH' };
    }

    return { duplicate: false, settled: false, status: nextStatus };
  });
}

export function verifyHmacSignature(rawBody: string, signature: string | null, secret: string | undefined): boolean {
  if (!signature || !secret) return false;
  const cleanSig = signature.replace(/^sha256=/i, '').trim();
  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(cleanSig, 'utf8');
  const b = Buffer.from(expectedHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
