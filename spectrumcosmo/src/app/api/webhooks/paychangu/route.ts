import { NextRequest, NextResponse } from 'next/server';
import { settlePaymentWebhook, verifyHmacSignature } from '@/lib/payments/ledger';
import { verifyPayChanguTransaction } from '@/lib/payments/paychangu';

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature =
    req.headers.get('signature') ||
    req.headers.get('x-paychangu-signature');

  const webhookSecret =
    process.env.PAYCHANGU_WEBHOOK_SECRET || process.env.PAYCHANGU_SECRET_KEY;

  const signatureValid = verifyHmacSignature(rawBody, signature, webhookSecret);
  if (!signatureValid) {
    console.warn('[paychangu-webhook] Invalid signature header');
    return NextResponse.json({ error: 'Invalid PayChangu signature' }, { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const data = payload?.data ?? payload ?? {};
  const txRef = String(
    data?.tx_ref ||
      payload?.tx_ref ||
      data?.reference ||
      payload?.reference ||
      ''
  ).trim();

  if (!txRef) {
    return NextResponse.json({ error: 'Missing tx_ref' }, { status: 400 });
  }

  const eventType = String(
    payload?.event_type || data?.event_type || payload?.event || 'webhook'
  );
  const chargeId = data?.charge_id ? String(data.charge_id) : null;

  // Verify final state server-side for Standard/Checkout transactions
  let isPaid = false;
  let paidAmount: number | null =
    data?.amount !== undefined && data?.amount !== null && data?.amount !== ''
      ? Number(data.amount)
      : null;
  let paidCurrency: string | null = data?.currency ? String(data.currency) : null;
  let providerReference: string | null =
    data?.reference || chargeId || txRef;

  if (!chargeId) {
    const verified = await verifyPayChanguTransaction(txRef);
    isPaid = verified.verified && verified.isPaid;
    if (verified.amount !== null) paidAmount = verified.amount;
    if (verified.currency) paidCurrency = verified.currency;
    if (verified.reference) providerReference = verified.reference;
  } else {
    const rawStatus = String(data?.status || payload?.status || '').toLowerCase();
    isPaid = rawStatus === 'success' || rawStatus === 'successful' || rawStatus === 'paid';
  }

  const eventKey = `paychangu:${txRef}:${eventType}:${chargeId || (isPaid ? 'paid' : 'update')}`;

  const result = await settlePaymentWebhook({
    provider: 'paychangu',
    eventKey,
    txRef,
    providerReference,
    paidAmount: Number.isFinite(paidAmount as number) ? paidAmount : null,
    paidCurrency,
    isPaid,
    signatureValid: true,
    rawPayload: {
      webhook: payload,
      verifiedAt: new Date().toISOString(),
    },
  });

  return NextResponse.json({ received: 'acknowledged', ...result });
}
