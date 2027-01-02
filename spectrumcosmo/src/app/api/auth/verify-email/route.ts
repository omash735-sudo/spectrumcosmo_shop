import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const token = url.searchParams.get('token');
  const base = process.env.NEXT_PUBLIC_APP_URL || url.origin;

  if (!token) {
    return NextResponse.json({ error: 'Token required' }, { status: 400 });
  }

  try {
    const sql = getDb();
    const [verification] = await sql`
      SELECT user_id, expires_at
      FROM email_verifications
      WHERE token = ${token}
    `;

    if (!verification) {
      return NextResponse.redirect(new URL('/auth?error=invalid_token', base));
    }

    if (new Date() > new Date(verification.expires_at)) {
      await sql`DELETE FROM email_verifications WHERE token = ${token}`;
      return NextResponse.redirect(new URL('/auth?error=expired_token', base));
    }

    await sql`
      UPDATE users
      SET email_verified = true, email_verified_at = NOW()
      WHERE id = ${verification.user_id}
    `;
    await sql`DELETE FROM email_verifications WHERE token = ${token}`;

    return NextResponse.redirect(new URL('/auth?verified=true', base));
  } catch (err) {
    console.error('Verify email error:', err);
    return NextResponse.redirect(new URL('/auth?error=server_error', base));
  }
}
