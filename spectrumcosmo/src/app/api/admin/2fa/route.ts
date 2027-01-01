import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { logAdminAction } from '@/lib/admin-audit';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const adminSession = await getAdminFromCookies();
  if (!adminSession) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { action, code } = await req.json();
    const sql = getDb();
    const auditEmail = adminSession.email ?? adminSession.id;
    const adminIdNum = Number(adminSession.id);

    if (action === 'enable') {
      const accountLabel = adminSession.email || adminSession.id;
      if (!accountLabel) {
        return NextResponse.json({ error: 'Admin account identifier missing' }, { status: 400 });
      }

      const { authenticator } = await import('otplib');
      const secret = authenticator.generateSecret();

      await sql`
        UPDATE users SET two_factor_secret = ${secret}, two_factor_pending = true WHERE id = ${adminSession.id}
      `;

      const otpauth = authenticator.keyuri(accountLabel, 'SpectrumCosmo', secret);
      return NextResponse.json({ secret, otpauth });
    }

    if (action === 'verify') {
      const { authenticator } = await import('otplib');
      const [admin] = await sql`SELECT two_factor_secret FROM users WHERE id = ${adminSession.id}`;

      if (!admin?.two_factor_secret) {
        return NextResponse.json({ error: '2FA not setup' }, { status: 400 });
      }

      const isValid = authenticator.verify({ token: code, secret: admin.two_factor_secret });

      if (isValid) {
        await sql`UPDATE users SET two_factor_enabled = true, two_factor_pending = false WHERE id = ${adminSession.id}`;
        if (!Number.isNaN(adminIdNum)) {
          await logAdminAction(adminIdNum, auditEmail, '2fa_enabled', 'admin', adminSession.id, { success: true });
        }
        return NextResponse.json({ success: true });
      }

      return NextResponse.json({ error: 'Invalid code' }, { status: 400 });
    }

    if (action === 'disable') {
      await sql`UPDATE users SET two_factor_enabled = false, two_factor_secret = NULL WHERE id = ${adminSession.id}`;
      if (!Number.isNaN(adminIdNum)) {
        await logAdminAction(adminIdNum, auditEmail, '2fa_disabled', 'admin', adminSession.id);
      }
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
    const [admin] = await sql`SELECT two_factor_enabled FROM users WHERE id = ${adminSession.id}`;

    return NextResponse.json({ enabled: admin?.two_factor_enabled || false });
  } catch (err) {
    console.error('2FA status error:', err);
    return NextResponse.json({ error: 'Failed to fetch 2FA status' }, { status: 500 });
  }
}
