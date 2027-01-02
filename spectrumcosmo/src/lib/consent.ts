export const CONSENT_COOKIE_NAME = 'sc_consent';
export const CONSENT_VERSION = '2027-01-v1';
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180; // 180 days (6 months)

export type ConsentStatus = 'accepted_all' | 'rejected_optional' | 'customized';

export interface ConsentCategories {
  necessary: true;
  functional: boolean;
  analytics: boolean;
  marketing: boolean;
}

export interface ConsentState {
  version: string;
  status: ConsentStatus;
  categories: ConsentCategories;
  timestamp: string;
  receiptId: string;
}

export const DEFAULT_CATEGORIES: ConsentCategories = {
  necessary: true,
  functional: false,
  analytics: false,
  marketing: false,
};

function generateReceiptId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `sc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createConsentState(
  status: ConsentStatus,
  overrides?: Partial<Omit<ConsentCategories, 'necessary'>>
): ConsentState {
  const categories: ConsentCategories = {
    necessary: true,
    functional: status === 'accepted_all' ? true : status === 'rejected_optional' ? false : Boolean(overrides?.functional),
    analytics: status === 'accepted_all' ? true : status === 'rejected_optional' ? false : Boolean(overrides?.analytics),
    marketing: status === 'accepted_all' ? true : status === 'rejected_optional' ? false : Boolean(overrides?.marketing),
  };

  return {
    version: CONSENT_VERSION,
    status,
    categories,
    timestamp: new Date().toISOString(),
    receiptId: generateReceiptId(),
  };
}

export function parseConsentCookie(raw: string | undefined | null): ConsentState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<ConsentState>;
    if (!parsed || parsed.version !== CONSENT_VERSION || !parsed.categories) {
      return null;
    }
    return {
      version: parsed.version,
      status:
        parsed.status === 'accepted_all' ||
        parsed.status === 'rejected_optional' ||
        parsed.status === 'customized'
          ? parsed.status
          : 'customized',
      categories: {
        necessary: true,
        functional: Boolean(parsed.categories.functional),
        analytics: Boolean(parsed.categories.analytics),
        marketing: Boolean(parsed.categories.marketing),
      },
      timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : new Date().toISOString(),
      receiptId: typeof parsed.receiptId === 'string' ? parsed.receiptId : generateReceiptId(),
    };
  } catch {
    return null;
  }
}

export function readClientConsent(): ConsentState | null {
  if (typeof document === 'undefined') return null;
  const cookies = document.cookie ? document.cookie.split('; ') : [];
  const entry = cookies.find((c) => c.startsWith(`${CONSENT_COOKIE_NAME}=`));
  if (!entry) return null;
  const value = entry.slice(CONSENT_COOKIE_NAME.length + 1);
  return parseConsentCookie(value);
}

export function writeClientConsent(state: ConsentState): void {
  if (typeof document === 'undefined') return;
  const encoded = encodeURIComponent(JSON.stringify(state));
  const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:';
  const parts = [
    `${CONSENT_COOKIE_NAME}=${encoded}`,
    `Path=/`,
    `Max-Age=${CONSENT_MAX_AGE_SECONDS}`,
    `SameSite=Lax`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  document.cookie = parts.join('; ');
}

export function hasConsent(category: keyof ConsentCategories): boolean {
  if (category === 'necessary') return true;
  const current = readClientConsent();
  return Boolean(current?.categories[category]);
}
