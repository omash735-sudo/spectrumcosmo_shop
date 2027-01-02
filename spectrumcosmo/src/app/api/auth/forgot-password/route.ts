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
    const rlKey = `forgot-password:${ip}`;
    const count = await redis.incr(rlKey);
    if (count === 1) await redis.expire(rlKey, 60 * 15);
    if (count > 5) {
      return NextResponse.json(
        { error: 'Too many reset requests. Please try again shortly.' },
        { status: 429 }
      );
    }

    const sql = getDb();
    await sql`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        user_id UUID NOT NULL PRIMARY KEY,
        token TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `;

    const [user] = await sql`
      SELECT id, email, name
      FROM users
      WHERE email = ${email}
        AND (deleted_at IS NULL OR deleted_at > NOW())
        AND account_status NOT IN ('frozen', 'banned')
    `;

    if (!user) {
      return NextResponse.json({ success: true });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await sql`DELETE FROM password_reset_tokens WHERE user_id = ${user.id}`;
    await sql`
      INSERT INTO password_reset_tokens (user_id, token, expires_at)
      VALUES (${user.id}, ${resetToken}, ${expiresAt})
    `;

    const base = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
    const resetUrl = `${base}/reset-password?token=${resetToken}`;
    const safeName = escapeHtml(user.name || user.email);

    const html = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e0e0e0; border-radius: 20px; overflow: hidden;">
        <div style="background: #F97316; padding: 24px 20px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 28px;">Reset Your Password</h1>
        </div>
        <div style="padding: 24px; background: white;">
          <p style="font-size: 16px; color: #333;">Hi <strong>${safeName}</strong>,</p>
          <p style="font-size: 15px; line-height: 1.5; color: #555;">Click below to reset your SpectrumCosmo password (valid for 1 hour):</p>
          <div style="text-align: center; margin: 32px 0;">
            <a href="${resetUrl}" style="background: #F97316; color: white; padding: 12px 28px; text-decoration: none; border-radius: 40px; font-weight: bold; display: inline-block;">Reset Password</a>
          </div>
        </div>
      </div>
    `;

    sendMail({
      to: user.email,
      subject: 'Password Reset Request – SpectrumCosmo',
      text: `Reset your password: ${resetUrl}`,
      html,
    }).catch((err) => console.error('Failed to send password reset email:', err));

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Forgot password error:', err);
    return NextResponse.json(
      { error: 'Unable to process your request. Please try again later.' },
      { status: 500 }
    );
  }
}
