import { NextRequest, NextResponse } from 'next/server';
import { settlePaymentWebhook, verifyHmacSignature } from '@/lib/payments/ledger';

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-onekhusa-signature') || req.headers.get('signature');
  const validSig = verifyHmacSignature(rawBody, signature, process.env.ONEKHUSA_WEBHOOK_SECRET);

  if (!validSig) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const data = payload?.data ?? payload;
  const txRef = String(data?.reference || data?.tx_ref || '');
  if (!txRef) {
    return NextResponse.json({ error: 'Missing reference' }, { status: 400 });
  }

  const status = String(data?.status || payload?.event || '').toLowerCase();
  const isPaid = status === 'paid' || status === 'completed' || status === 'success';
  const eventKey = `onekhusa:${txRef}:${status}:${data?.transaction_id || data?.id || ''}`;

  const result = await settlePaymentWebhook({
    provider: 'onekhusa',
    eventKey,
    txRef,
    providerReference: data?.transaction_id ?? data?.id ?? null,
    paidAmount: data?.amount !== undefined ? Number(data.amount) : null,
    paidCurrency: data?.currency ?? null,
    isPaid,
    signatureValid: true,
    rawPayload: payload,
  });

  return NextResponse.json({ received: true, ...result });
}
