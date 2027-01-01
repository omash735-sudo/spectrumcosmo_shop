// app/api/admin/settings/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { queryMany } from '@/lib/db';

export const dynamic = 'force-dynamic';

async function upsertSettings(updates: Record<string, unknown>) {
  for (const [key, value] of Object.entries(updates)) {
    await queryMany`
      INSERT INTO system_settings (setting_key, setting_value, updated_at)
      VALUES (${key}, ${String(value)}, NOW())
      ON CONFLICT (setting_key) DO UPDATE 
      SET setting_value = EXCLUDED.setting_value, updated_at = NOW()
    `;
  }
}

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const rows = await queryMany<{ setting_key: string; setting_value: string }>`
      SELECT setting_key, setting_value FROM system_settings
    `;
    const settings = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
    return NextResponse.json(settings);
  } catch (err) {
    console.error('Settings fetch error:', err);
    return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const updates = await req.json();
    await upsertSettings(updates);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Settings update error:', err);
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
}

// PATCH – same as PUT for simplicity (idempotent)
export async function PATCH(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const updates = await req.json();
    await upsertSettings(updates);
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Settings update error:', err);
    return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 });
  }
}
