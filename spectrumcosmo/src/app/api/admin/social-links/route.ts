import { NextRequest, NextResponse } from 'next/server';
import { getDb, queryOne } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const ALLOWED_KEYS = ['instagram', 'twitter', 'facebook', 'tiktok', 'whatsapp', 'email'] as const;

const defaultSocialLinks = {
  instagram: '',
  twitter: '',
  facebook: '',
  tiktok: '',
  whatsapp: '',
  email: 'spectrumcosmo01@gmail.com',
};

function sanitizeSocialLinks(raw: unknown) {
  const source =
    typeof raw === 'string'
      ? (() => {
          try {
            return JSON.parse(raw);
          } catch {
            return {};
          }
        })()
      : raw && typeof raw === 'object'
        ? (raw as Record<string, unknown>)
        : {};

  const result = { ...defaultSocialLinks };
  for (const key of ALLOWED_KEYS) {
    const val = source[key];
    if (typeof val === 'string') {
      result[key] = val.trim();
    }
  }
  return result;
}

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    getDb();

    const socialLinksRow = await queryOne<{ setting_value: unknown }>`
      SELECT setting_value FROM system_settings WHERE setting_key = 'social_links'
    `;

    return NextResponse.json(sanitizeSocialLinks(socialLinksRow?.setting_value));
  } catch (err) {
    console.error('Failed to fetch social links:', err);
    return NextResponse.json({ error: 'Failed to fetch social links' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();
    const body = await req.json();
    const sanitized = sanitizeSocialLinks(body);

    await sql`
      INSERT INTO system_settings (setting_key, setting_value, updated_at)
      VALUES ('social_links', ${JSON.stringify(sanitized)}::jsonb, NOW())
      ON CONFLICT (setting_key) DO UPDATE
      SET setting_value = EXCLUDED.setting_value, updated_at = NOW()
    `;

    return NextResponse.json({ success: true, data: sanitized });
  } catch (err) {
    console.error('Failed to update social links:', err);
    return NextResponse.json({ error: 'Failed to update social links' }, { status: 500 });
  }
}
