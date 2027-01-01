// app/api/admin/social-links/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getDb, queryOne } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const defaultSocialLinks = {
  instagram: '',
  twitter: '',
  facebook: '',
  tiktok: '',
  whatsapp: '',
  email: 'spectrumcosmo01@gmail.com',
};

function parseSocialLinks(raw: unknown) {
  if (!raw) return defaultSocialLinks;
  if (typeof raw === 'string') {
    try {
      return { ...defaultSocialLinks, ...JSON.parse(raw) };
    } catch {
      return defaultSocialLinks;
    }
  }
  if (typeof raw === 'object') {
    return { ...defaultSocialLinks, ...(raw as Record<string, unknown>) };
  }
  return defaultSocialLinks;
}

export async function GET() {
  try {
    const sql = getDb();

    const socialLinksRow = await queryOne<{ setting_value: unknown }>`
      SELECT setting_value FROM system_settings WHERE setting_key = 'social_links'
    `;

    const socialLinks = parseSocialLinks(socialLinksRow?.setting_value);
    return NextResponse.json(socialLinks);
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

    await sql`
      INSERT INTO system_settings (setting_key, setting_value, updated_at)
      VALUES ('social_links', ${JSON.stringify(body)}::jsonb, NOW())
      ON CONFLICT (setting_key) DO UPDATE 
      SET setting_value = EXCLUDED.setting_value, updated_at = NOW()
    `;

    return NextResponse.json({ success: true, data: body });
  } catch (err) {
    console.error('Failed to update social links:', err);
    return NextResponse.json({ error: 'Failed to update social links' }, { status: 500 });
  }
}
