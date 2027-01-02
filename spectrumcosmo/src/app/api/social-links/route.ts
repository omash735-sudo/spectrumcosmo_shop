import { NextResponse } from 'next/server';
import { getDb, queryOne } from '@/lib/db';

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
    getDb();

    const socialLinksRow = await queryOne<{ setting_value: unknown }>`
      SELECT setting_value FROM system_settings WHERE setting_key = 'social_links'
    `;

    const socialLinks = parseSocialLinks(socialLinksRow?.setting_value);
    return NextResponse.json(socialLinks, {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (err) {
    console.error('Failed to fetch public social links:', err);
    return NextResponse.json(defaultSocialLinks);
  }
}
