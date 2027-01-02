import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDb } from '@/lib/db';
import { getRedis } from '@/lib/redis';
import { sendMail } from '@/lib/mailer';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email) {
      return NextResponse.json({ error: 'Email required' }, { status: 400 });
    }

    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown';
    const redis = getRedis();
    const rlKey = `resend-verification:${ip}:${email}`;
    const count = await redis.incr(rlKey);
    if (count === 1) await redis.expire(rlKey, 60 * 5);
    if (count > 3) {
      return NextResponse.json(
        { error: 'Please wait a few minutes before requesting another verification email.' },
        { status: 429 }
      );
    }

    const sql = getDb();
    const [user] = await sql`
      SELECT id, email, name, email_verified
      FROM users
      WHERE email = ${email}
        AND (deleted_at IS NULL OR deleted_at > NOW())
        AND account_status NOT IN ('banned', 'frozen')
    `;

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    if (user.email_verified) {
      return NextResponse.json({ error: 'Email already verified' }, { status: 400 });
    }

    await sql`DELETE FROM email_verifications WHERE user_id = ${user.id}`;
    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await sql`
      INSERT INTO email_verifications (user_id, token, expires_at)
      VALUES (${user.id}, ${token}, ${expiresAt})
    `;

    const base = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
    const verificationUrl = `${base}/api/auth/verify-email?token=${token}`;
    const safeName = escapeHtml(user.name || user.email);

    const html = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e0e0e0; border-radius: 20px; overflow: hidden;">
        <div style="background: #F97316; padding: 24px 20px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Verify Your Email</h1>
        </div>
        <div style="padding: 24px; background: white;">
          <p style="font-size: 16px; color: #333;">Hi <strong>${safeName}</strong>,</p>
          <p style="font-size: 15px; line-height: 1.5; color: #555;">Verify your email address (valid for 24 hours):</p>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${verificationUrl}" style="background: #F97316; color: white; padding: 12px 28px; text-decoration: none; border-radius: 40px; font-weight: bold; display: inline-block;">Verify Email Address</a>
          </div>
        </div>
      </div>
    `;

    await sendMail({
      to: user.email,
      subject: 'Verify your email address – SpectrumCosmo',
      text: `Verify your email: ${verificationUrl}`,
      html,
    });

    return NextResponse.json({ success: true, message: 'Verification email sent' });
  } catch (err) {
    console.error('Resend verification error:', err);
    return NextResponse.json(
      { error: 'Unable to resend verification email' },
      { status: 500 }
    );
  }
}
