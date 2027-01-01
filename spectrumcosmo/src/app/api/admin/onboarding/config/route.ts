import { NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { queryOne } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const config = await queryOne<{ key: string; value: string; isEnabled: boolean }>`
      SELECT 
        key,
        value,
        is_enabled as "isEnabled"
      FROM system_config
      WHERE key = 'onboarding_enabled'
    `;

    const isEnabled = config ? Boolean(config.isEnabled) : true;

    return NextResponse.json({ isEnabled });
  } catch (error) {
    console.error('Failed to fetch onboarding config:', error);
    return NextResponse.json({ isEnabled: true });
  }
}

export async function PUT(request: Request) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { isEnabled } = body ?? {};

    if (typeof isEnabled !== 'boolean') {
      return NextResponse.json({ error: 'isEnabled must be a boolean' }, { status: 400 });
    }

    await queryOne`
      INSERT INTO system_config (key, value, is_enabled, updated_at)
      VALUES ('onboarding_enabled', ${String(isEnabled)}, ${isEnabled}, NOW())
      ON CONFLICT (key) 
      DO UPDATE SET 
        value = EXCLUDED.value,
        is_enabled = EXCLUDED.is_enabled,
        updated_at = NOW()
    `;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to update onboarding config:', error);
    return NextResponse.json(
      { error: 'Failed to update onboarding config' },
      { status: 500 }
    );
  }
}
