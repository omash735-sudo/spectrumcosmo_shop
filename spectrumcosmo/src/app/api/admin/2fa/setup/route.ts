import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const adminSession = await getAdminFromCookies();
  if (!adminSession) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { action, token } = await req.json();
    const sql = getDb();

    if (action === 'generate') {
      const accountLabel = adminSession.email || adminSession.id;
      if (!accountLabel) {
        return NextResponse.json({ error: 'Admin account identifier missing' }, { status: 400 });
      }

      const secret = authenticator.generateSecret();

      await sql`
        UPDATE users 
        SET two_factor_secret = ${secret}, two_factor_enabled = false 
        WHERE id = ${adminSession.id}
      `;

      const otpauth = authenticator.keyuri(accountLabel, 'SpectrumCosmo', secret);
      const qrCode = await QRCode.toDataURL(otpauth);

      const backupCodes = Array.from({ length: 10 }, () =>
        Math.random().toString(36).substring(2, 10).toUpperCase()
      );

      await sql`
        UPDATE users SET two_factor_backup_codes = ${JSON.stringify(backupCodes)} 
        WHERE id = ${adminSession.id}
      `;

      return NextResponse.json({
        secret,
        qrCode,
        backupCodes,
      });
    }

    if (action === 'verify') {
      const [admin] = await sql`
        SELECT two_factor_secret FROM users WHERE id = ${adminSession.id}
      `;

      if (!admin?.two_factor_secret) {
        return NextResponse.json({ error: '2FA not initialized' }, { status: 400 });
      }

      const isValid = authenticator.verify({
        token,
        secret: admin.two_factor_secret,
      });

      if (isValid) {
        await sql`
          UPDATE users 
          SET two_factor_enabled = true 
          WHERE id = ${adminSession.id}
        `;

        await sql`
          INSERT INTO security_logs (user_id, action_type, ip_address, details, created_at)
          VALUES (${adminSession.id}, 'admin_2fa_enabled', ${req.headers.get('x-forwarded-for') || 'unknown'}, ${JSON.stringify({ success: true })}, NOW())
        `;

        return NextResponse.json({ success: true });
      }

      return NextResponse.json({ error: 'Invalid code' }, { status: 400 });
    }

    if (action === 'disable') {
      const [admin] = await sql`
        SELECT two_factor_enabled FROM users WHERE id = ${adminSession.id}
      `;

      if (!admin?.two_factor_enabled) {
        return NextResponse.json({ error: '2FA not enabled' }, { status: 400 });
      }

      await sql`
        UPDATE users 
        SET two_factor_enabled = false, two_factor_secret = NULL, two_factor_backup_codes = NULL 
        WHERE id = ${adminSession.id}
      `;

      await sql`
        INSERT INTO security_logs (user_id, action_type, ip_address, details, created_at)
        VALUES (${adminSession.id}, 'admin_2fa_disabled', ${req.headers.get('x-forwarded-for') || 'unknown'}, ${JSON.stringify({})}, NOW())
      `;

      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    console.error('2FA error:', err);
    return NextResponse.json({ error: 'Failed to process 2FA request' }, { status: 500 });
  }
}

export async function GET() {
  const adminSession = await getAdminFromCookies();
  if (!adminSession) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();
    const [admin] = await sql`
      SELECT two_factor_enabled FROM users WHERE id = ${adminSession.id}
    `;

    return NextResponse.json({ enabled: admin?.two_factor_enabled || false });
  } catch (err) {
    console.error('2FA status error:', err);
    return NextResponse.json({ error: 'Failed to fetch 2FA status' }, { status: 500 });
  }
}
