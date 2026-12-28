export interface InitiatePayChanguInput {
  txRef: string;
  amount: number;
  currency: 'MWK' | 'USD' | string;
  email: string;
  customerName: string;
  callbackUrl: string;
  returnUrl: string;
  title?: string;
  description?: string;
  meta?: Record<string, unknown>;
}

export interface InitiatePayChanguResult {
  checkoutUrl: string | null;
  providerReference: string | null;
  rawResponse: unknown;
}

export interface VerifiedPayChanguTransaction {
  verified: boolean;
  isPaid: boolean;
  status: string;
  txRef: string | null;
  amount: number | null;
  currency: string | null;
  reference: string | null;
  rawResponse: unknown;
}

function getSecretKey(): string {
  const key = process.env.PAYCHANGU_SECRET_KEY;
  if (!key) {
    throw new Error('PAYCHANGU_SECRET_KEY is not configured');
  }
  return key;
}

export async function initiatePayChanguPayment(
  input: InitiatePayChanguInput
): Promise<InitiatePayChanguResult> {
  const secretKey = getSecretKey();
  const [firstName, ...rest] = String(input.customerName || 'Customer')
    .trim()
    .split(/\s+/);

  const res = await fetch('https://api.paychangu.com/payment', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secretKey}`,
    },
    body: JSON.stringify({
      amount: String(input.amount),
      currency: input.currency,
      tx_ref: input.txRef,
      email: input.email,
      first_name: firstName || 'Customer',
      last_name: rest.join(' ') || 'Guest',
      callback_url: input.callbackUrl,
      return_url: input.returnUrl,
      customization: {
        title: input.title || 'SpectrumCosmo Order',
        description: input.description || `Order ${input.txRef}`,
      },
      meta: input.meta ?? {},
    }),
  });

  const rawResponse = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`PayChangu initiation failed (${res.status})`);
    (err as any).details = rawResponse;
    throw err;
  }

  const data = (rawResponse as any)?.data ?? {};
  const checkoutUrl =
    data?.checkout_url ?? data?.data?.checkout_url ?? null;
  const providerReference =
    data?.data?.tx_ref ?? data?.tx_ref ?? data?.ref_id ?? input.txRef;

  return {
    checkoutUrl: typeof checkoutUrl === 'string' ? checkoutUrl : null,
    providerReference: providerReference ? String(providerReference) : null,
    rawResponse,
  };
}

export async function verifyPayChanguTransaction(
  txRef: string
): Promise<VerifiedPayChanguTransaction> {
  const secretKey = getSecretKey();
  const encodedRef = encodeURIComponent(txRef);

  const res = await fetch(`https://api.paychangu.com/verify-payment/${encodedRef}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${secretKey}`,
    },
  });

  const rawResponse = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      verified: false,
      isPaid: false,
      status: `http_${res.status}`,
      txRef: null,
      amount: null,
      currency: null,
      reference: null,
      rawResponse,
    };
  }

  const root = rawResponse as any;
  const tx = root?.data ?? root;
  const status = String(tx?.status ?? root?.status ?? '').toLowerCase();
  const isPaid =
    root?.status === 'success' &&
    (status === 'success' || status === 'successful' || status === 'paid');

  const amountRaw = tx?.amount;
  const parsedAmount =
    amountRaw !== undefined && amountRaw !== null && amountRaw !== ''
      ? Number(amountRaw)
      : null;

  return {
    verified: true,
    isPaid,
    status,
    txRef: tx?.tx_ref ? String(tx.tx_ref) : txRef,
    amount: Number.isFinite(parsedAmount as number) ? parsedAmount : null,
    currency: tx?.currency ? String(tx.currency) : null,
    reference: tx?.reference ? String(tx.reference) : null,
    rawResponse,
  };
}
