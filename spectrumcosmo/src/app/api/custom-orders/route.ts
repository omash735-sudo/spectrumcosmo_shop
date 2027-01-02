// app/api/custom-orders/route.ts
import { NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

const REQUEST_TYPES = ['anime', 'fashion', 'electronics', 'other'] as const;
const RESEARCH_MODES = ['find_for_me', 'already_found'] as const;
const CHANNELS = ['whatsapp', 'email'] as const;
const CURRENCIES = ['MWK', 'RMB', 'USD', 'EUR', 'GBP'] as const;

const MAX_FILES = 4;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const clean = (v: unknown, max: number) =>
  typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';

const cleanMultiline = (v: unknown, max: number) =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

function isSafeUrl(raw: string): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

function buildReference(): string {
  const year = new Date().getFullYear();
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  return `SC-CO-${year}-${suffix}`;
}

async function uploadToCloudinary(file: File, reference: string): Promise<string | null> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  const arrayBuffer = await file.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString('base64');
  const dataUri = `data:${file.type};base64,${base64}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = `spectrumcosmo/custom-orders/${reference}`;

  const crypto = await import('crypto');
  const signature = crypto
    .createHash('sha1')
    .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
    .digest('hex');

  const body = new URLSearchParams({
    file: dataUri,
    api_key: apiKey,
    timestamp: String(timestamp),
    signature,
    folder,
  });

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
    method: 'POST',
    body,
  });

  if (!res.ok) {
    throw new Error(`Cloudinary upload failed (${res.status})`);
  }

  const json = (await res.json()) as { secure_url?: string };
  return json.secure_url || null;
}

async function sendAdminNotificationEmail(payload: {
  reference: string;
  requestType: string;
  productName: string;
  quantity: number;
  researchMode: string;
  referencePrice: string;
  currency: string;
  productUrl: string;
  fullName: string;
  whatsapp: string;
  email: string;
  location: string;
  preferredChannel: string;
  description: string;
  imageUrls: string[];
}) {
  const resendKey = process.env.RESEND_API_KEY;
  const notifyTo = process.env.CUSTOM_ORDERS_NOTIFY_EMAIL || 'spectrumcosmo01@gmail.com';
  const fromAddr = process.env.EMAIL_FROM || 'SpectrumCosmo <no-reply@spectrumcosmo.com>';

  if (!resendKey) return;

  const text = [
    `New Custom Order Request: ${payload.reference}`,
    `Category: ${payload.requestType}`,
    `Product: ${payload.productName} (Qty: ${payload.quantity})`,
    `Research: ${payload.researchMode}${
      payload.referencePrice ? ` | Ref Price: ${payload.currency} ${payload.referencePrice}` : ''
    }`,
    payload.productUrl ? `URL: ${payload.productUrl}` : null,
    `Customer: ${payload.fullName}`,
    `WhatsApp: ${payload.whatsapp || '—'}`,
    `Email: ${payload.email || '—'}`,
    `Location: ${payload.location || '—'}`,
    `Preferred channel: ${payload.preferredChannel}`,
    `Images: ${payload.imageUrls.length ? payload.imageUrls.join('\n') : 'None'}`,
    '',
    'Description:',
    payload.description,
  ]
    .filter(Boolean)
    .join('\n');

  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddr,
      to: [notifyTo],
      subject: `[${payload.reference}] Custom Order: ${payload.productName}`,
      text,
    }),
  }).catch((err) => {
    console.error('Custom order email notification failed:', err);
  });
}

export async function POST(request: Request) {
  const contentType = request.headers.get('content-type') || '';
  const idempotencyKey = clean(request.headers.get('idempotency-key'), 128);

  let raw: Record<string, unknown> = {};
  let files: File[] = [];

  try {
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      for (const [key, value] of formData.entries()) {
        if (value instanceof File) {
          if (key === 'images' && value.size > 0) {
            files.push(value);
          }
        } else {
          raw[key] = value;
        }
      }
    } else {
      raw = (await request.json()) as Record<string, unknown>;
    }
  } catch {
    return NextResponse.json(
      { error: 'Invalid request.' },
      { status: 400, headers: corsHeaders }
    );
  }

  // Honeypot: real people never fill this hidden field. Pretend success.
  if (typeof raw.website === 'string' && raw.website.trim() !== '') {
    return NextResponse.json(
      { success: true, reference: 'SC-CO-PREVIEW-0000' },
      { headers: corsHeaders }
    );
  }

  const fullName = clean(raw.full_name ?? raw.name, 120);
  const legacyContact = clean(raw.contact, 120);
  const whatsapp = clean(raw.whatsapp, 40);
  const email = clean(raw.email, 160);
  const location = clean(raw.location, 160);

  const preferredChannel = CHANNELS.includes(raw.preferred_channel as (typeof CHANNELS)[number])
    ? (raw.preferred_channel as (typeof CHANNELS)[number])
    : email && !whatsapp
    ? 'email'
    : 'whatsapp';

  const requestType = REQUEST_TYPES.includes(raw.request_type as (typeof REQUEST_TYPES)[number])
    ? (raw.request_type as (typeof REQUEST_TYPES)[number])
    : 'other';

  const itemType = clean(raw.item_type, 60) || requestType;
  const productName = clean(raw.product_name, 180) || itemType;
  const variantNotes = clean(raw.variant_notes, 240);
  const productUrl = isSafeUrl(clean(raw.product_url, 500));
  const quantity = Math.min(1000, Math.max(1, Math.floor(Number(raw.quantity) || 1)));

  const researchMode = RESEARCH_MODES.includes(
    raw.research_mode as (typeof RESEARCH_MODES)[number]
  )
    ? (raw.research_mode as (typeof RESEARCH_MODES)[number])
    : 'find_for_me';

  const supplierName = clean(raw.supplier_name, 160);
  const referencePrice = clean(raw.reference_price, 40);
  const currency = CURRENCIES.includes(raw.currency as (typeof CURRENCIES)[number])
    ? (raw.currency as (typeof CURRENCIES)[number])
    : 'MWK';
  const listingNotes = cleanMultiline(raw.listing_notes, 1000);
  const notes = cleanMultiline(raw.notes, 1000);

  const descriptionParts = [
    cleanMultiline(raw.description, 2000),
    variantNotes ? `Variants: ${variantNotes}` : '',
    listingNotes ? `Listing notes: ${listingNotes}` : '',
    notes ? `Extra notes: ${notes}` : '',
  ].filter(Boolean);
  const description = descriptionParts.join('\n\n').slice(0, 2500);

  if (fullName.length < 2) {
    return NextResponse.json(
      { error: 'Please enter your name.' },
      { status: 400, headers: corsHeaders }
    );
  }

  const effectiveContact = whatsapp || email || legacyContact;
  const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(effectiveContact);
  const looksLikePhone = effectiveContact.replace(/\D/g, '').length >= 7;
  if (!looksLikeEmail && !looksLikePhone) {
    return NextResponse.json(
      { error: 'Please enter a WhatsApp number or email address we can reach you on.' },
      { status: 400, headers: corsHeaders }
    );
  }

  if (description.length < 10) {
    return NextResponse.json(
      { error: 'Please describe what you would like us to source or make.' },
      { status: 400, headers: corsHeaders }
    );
  }

  if (files.length > MAX_FILES) {
    return NextResponse.json(
      { error: `You can attach up to ${MAX_FILES} reference images.` },
      { status: 400, headers: corsHeaders }
    );
  }

  for (const file of files) {
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: 'Only JPG, PNG, WebP, or GIF images are allowed.' },
        { status: 400, headers: corsHeaders }
      );
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: `"${file.name}" exceeds the 5 MB limit.` },
        { status: 400, headers: corsHeaders }
      );
    }
  }

  const reference = buildReference();
  const imageUrls: string[] = [];

  try {
    for (const file of files) {
      const uploadedUrl = await uploadToCloudinary(file, reference);
      if (uploadedUrl) {
        imageUrls.push(uploadedUrl);
      }
    }
  } catch (err) {
    console.error('Custom order image upload failed:', err);
    return NextResponse.json(
      { error: 'Could not upload reference images. Please try again.' },
      { status: 502, headers: corsHeaders }
    );
  }

  try {
    const metadataJson = JSON.stringify({
      reference,
      request_type: requestType,
      product_name: productName,
      variant_notes: variantNotes || null,
      product_url: productUrl || null,
      research_mode: researchMode,
      supplier_name: supplierName || null,
      reference_price: referencePrice || null,
      currency,
      whatsapp: whatsapp || null,
      email: email || null,
      location: location || null,
      preferred_channel: preferredChannel,
      image_urls: imageUrls,
      idempotency_key: idempotencyKey || null,
      status: 'new',
    });

    // Keeps compatibility with your existing `custom_orders` columns while storing
    // reverse-shopping metadata in `description` if you haven't added extra columns yet.
    const storedDescription = `${description}\n\n---\n${metadataJson}`;

    const row = await queryOne<{ id: string }>`
      INSERT INTO custom_orders (name, contact, item_type, quantity, description)
      VALUES (${fullName}, ${effectiveContact}, ${itemType}, ${quantity}, ${storedDescription})
      RETURNING id
    `;

    await sendAdminNotificationEmail({
      reference,
      requestType,
      productName,
      quantity,
      researchMode,
      referencePrice,
      currency,
      productUrl,
      fullName,
      whatsapp,
      email,
      location,
      preferredChannel,
      description,
      imageUrls,
    });

    return NextResponse.json(
      {
        success: true,
        id: row?.id ?? null,
        reference,
        status: 'new',
        image_urls: imageUrls,
      },
      { status: 201, headers: corsHeaders }
    );
  } catch (err) {
    console.error('Custom order insert failed:', err);
    return NextResponse.json(
      { error: 'Could not save your request. Please try again.' },
      { status: 500, headers: corsHeaders }
    );
  }
}
