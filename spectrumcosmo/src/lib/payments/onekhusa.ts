import crypto from 'crypto';

export type OneKhusaFlow = 'hosted' | 'direct_push';

export interface OneKhusaConfig {
  baseUrl: string;
  apiKey: string;
  apiSecret: string;
  organizationId: string;
  merchantAccountNumber: string;
  webhookSecret: string;
}

export interface InitiateOneKhusaPaymentInput {
  flow: OneKhusaFlow;
  reference: string;
  amount: number;
  currency: string;
  phoneNumber?: string | null;
  connectorId?: string | number | null;
  callbackUrl: string;
  returnUrl: string;
  cancelUrl?: string;
  description?: string;
  idempotencyKey: string;
}

export interface InitiateOneKhusaPaymentResult {
  checkoutUrl: string | null;
  providerReference: string | null;
  tan: string | null;
  rawResponse: unknown;
}

interface CachedToken {
  token: string;
  expiresAtMs: number;
}

let cachedToken: CachedToken | null = null;
let inflightTokenPromise: Promise<string> | null = null;

export function getOneKhusaConfig(): OneKhusaConfig {
  const envMode = (process.env.ONEKHUSA_ENV || 'sandbox').toLowerCase();
  const defaultBaseUrl =
    envMode === 'live' || envMode === 'production'
      ? 'https://api.onekhusa.com/live/v1'
      : 'https://api.onekhusa.com/sandbox/v1';

  return {
    baseUrl: (process.env.ONEKHUSA_API_BASE_URL || defaultBaseUrl).replace(/\/$/, ''),
    apiKey: process.env.ONEKHUSA_API_KEY || '',
    apiSecret: process.env.ONEKHUSA_API_SECRET || '',
    organizationId: process.env.ONEKHUSA_ORGANIZATION_ID || '',
    merchantAccountNumber: process.env.ONEKHUSA_MERCHANT_ACCOUNT_NUMBER || '',
    webhookSecret: process.env.ONEKHUSA_WEBHOOK_SECRET || '',
  };
}

export async function getOneKhusaAccessToken(forceRefresh = false): Promise<string> {
  const now = Date.now();
  // Refresh 30s before expiry to prevent mid-flight 401s
  if (!forceRefresh && cachedToken && cachedToken.expiresAtMs - 30_000 > now) {
    return cachedToken.token;
  }

  if (inflightTokenPromise) {
    return inflightTokenPromise;
  }

  const cfg = getOneKhusaConfig();
  if (!cfg.apiKey || !cfg.apiSecret) {
    throw new Error('ONEKHUSA_API_KEY and ONEKHUSA_API_SECRET must be set');
  }

  inflightTokenPromise = (async () => {
    const tokenEndpoint =
      process.env.ONEKHUSA_TOKEN_URL || `${cfg.baseUrl}/auth/token`;

    const res = await fetch(tokenEndpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Accept-Language': 'en',
      },
      body: JSON.stringify({
        apiKey: cfg.apiKey,
        apiSecret: cfg.apiSecret,
        organizationId: cfg.organizationId || undefined,
        merchantAccountNumber: cfg.merchantAccountNumber || undefined,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`OneKhusa token request failed (${res.status})`);
    }

    const token =
      data?.accessToken ||
      data?.access_token ||
      data?.token ||
      data?.data?.accessToken ||
      data?.data?.access_token;

    if (!token || typeof token !== 'string') {
      throw new Error('OneKhusa token response missing accessToken');
    }

    const expiresInSec = Number(
      data?.expiresIn ?? data?.expires_in ?? data?.data?.expiresIn ?? 300
    );
    cachedToken = {
      token,
      expiresAtMs: Date.now() + Math.max(60, expiresInSec) * 1000,
    };

    return token;
  })();

  try {
    return await inflightTokenPromise;
  } finally {
    inflightTokenPromise = null;
  }
}

export async function initiateOneKhusaPayment(
  input: InitiateOneKhusaPaymentInput
): Promise<InitiateOneKhusaPaymentResult> {
  const cfg = getOneKhusaConfig();
  const token = await getOneKhusaAccessToken();

  const endpoint =
    input.flow === 'hosted'
      ? process.env.ONEKHUSA_HOSTED_CHECKOUT_URL || `${cfg.baseUrl}/collections/checkout`
      : process.env.ONEKHUSA_DIRECT_PUSH_URL || `${cfg.baseUrl}/collections/push`;

  const payload =
    input.flow === 'hosted'
      ? {
          organizationId: cfg.organizationId,
          merchantAccountNumber: cfg.merchantAccountNumber,
          sourceReference: input.reference,
          amount: input.amount,
          currency: input.currency,
          description: input.description || `Order ${input.reference}`,
          callbackUrl: input.callbackUrl,
          successRedirectUrl: input.returnUrl,
          failureRedirectUrl: input.cancelUrl || input.returnUrl,
        }
      : {
          organizationId: cfg.organizationId,
          merchantAccountNumber: cfg.merchantAccountNumber,
          connectorId: input.connectorId ?? null,
          sourceReference: input.reference,
          amount: input.amount,
          currency: input.currency,
          phoneNumber: input.phoneNumber ?? null,
          callbackUrl: input.callbackUrl,
          description: input.description || `Order ${input.reference}`,
        };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'Accept-Language': 'en',
      Authorization: `Bearer ${token}`,
      'Idempotency-Key': input.idempotencyKey,
    },
    body: JSON.stringify(payload),
  });

  const rawResponse = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`OneKhusa ${input.flow} initiation failed (${res.status})`);
    (err as any).details = rawResponse;
    throw err;
  }

  const root = rawResponse?.data ?? rawResponse;
  const checkoutUrl =
    root?.checkoutUrl ?? root?.checkout_url ?? root?.paymentUrl ?? null;
  const providerReference =
    root?.transactionReference ??
    root?.transaction_reference ??
    root?.reference ??
    root?.id ??
    input.reference;
  const tan = root?.tan ?? root?.accountNumber ?? null;

  return {
    checkoutUrl: typeof checkoutUrl === 'string' ? checkoutUrl : null,
    providerReference: providerReference ? String(providerReference) : null,
    tan: tan ? String(tan) : null,
    rawResponse,
  };
}

export function verifyOneKhusaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string | undefined
): boolean {
  if (!rawBody || !signatureHeader || !secret) return false;

  const provided = signatureHeader
    .replace(/^sha512=/i, '')
    .trim()
    .toLowerCase();

  const expectedHex = crypto
    .createHmac('sha512', secret)
    .update(rawBody, 'utf8')
    .digest('hex')
    .toLowerCase();

  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expectedHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
