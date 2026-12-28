import { NextRequest, NextResponse } from 'next/server';
import { settlePaymentWebhook, verifyHmacSignature } from '@/lib/payments/ledger';

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('signature') || req.headers.get('x-paychangu-signature');
  const validSig = verifyHmacSignature(rawBody, signature, process.env.PAYCHANGU_WEBHOOK_SECRET);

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
  const txRef = String(data?.tx_ref || data?.reference || '');
  if (!txRef) {
    return NextResponse.json({ error: 'Missing tx_ref' }, { status: 400 });
  }

  const status = String(data?.status || payload?.event || '').toLowerCase();
  const isPaid = status === 'success' || status === 'successful' || status === 'paid' || status === 'payment.success';
  const eventKey = `paychangu:${txRef}:${status}:${data?.reference || data?.id || ''}`;

  const result = await settlePaymentWebhook({
    provider: 'paychangu',
    eventKey,
    txRef,
    providerReference: data?.reference ?? data?.id ?? null,
    paidAmount: data?.amount !== undefined ? Number(data.amount) : null,
    paidCurrency: data?.currency ?? null,
    isPaid,
    signatureValid: true,
    rawPayload: payload,
  });

  return NextResponse.json({ received: true, ...result });
}
