import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { getDb, queryOne, queryAsArray } from '@/lib/db';
import { getRedis } from '@/lib/redis';
import { logSecurityEvent } from '@/lib/security-logger';

const RESET_RATE_LIMIT = {
  maxAttempts: 8,
  windowSeconds: 15 * 60,
};

export async function POST(req: NextRequest) {
  const ipAddress =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  const userAgent = req.headers.get('user-agent') || 'unknown';

  try {
    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (!token || !newPassword) {
      return NextResponse.json(
        { error: 'Token and new password required' },
        { status: 400 }
      );
    }

    if (newPassword.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters' },
        { status: 400 }
      );
    }

    // Redis rate limit against brute-force token probing over mobile/carrier NAT
    const redis = getRedis();
    const rateLimitKey = `reset-password:attempts:${ipAddress}`;
    const attempts = await redis.incr(rateLimitKey);
    if (attempts === 1) {
      await redis.expire(rateLimitKey, RESET_RATE_LIMIT.windowSeconds);
    }
    if (attempts > RESET_RATE_LIMIT.maxAttempts) {
      const ttl = await redis.ttl(rateLimitKey);
      const minutesLeft = Math.max(1, Math.ceil(ttl / 60));
      return NextResponse.json(
        { error: `Too many reset attempts. Please try again in ${minutesLeft} minutes.` },
        { status: 429 }
      );
    }

    const sql = getDb();

    // 1. Find the reset token (must be unexpired)
    const reset = await queryOne<{ user_id: string; expires_at: Date }>`
      SELECT user_id, expires_at
      FROM password_reset_tokens
      WHERE token = ${token}
        AND expires_at > NOW()
    `;

    if (!reset) {
      await logSecurityEvent({
        actionType: 'password_reset_attempt',
        endpoint: '/api/auth/reset-password',
        requestMethod: 'POST',
        responseStatus: 400,
        ipAddress,
        userAgent,
        details: { reason: 'Invalid or expired reset token' },
      });
      return NextResponse.json(
        { error: 'Invalid or expired token' },
        { status: 400 }
      );
    }

    // 2. Hash new password
    const hashed = await bcrypt.hash(newPassword, 10);

    // 3. Update only active, non-deleted accounts
    const updatedUsers = await queryAsArray<{ id: string; email: string }>`
      UPDATE users
      SET password_hash = ${hashed}
      WHERE id = ${reset.user_id}
        AND (deleted_at IS NULL OR deleted_at > NOW())
        AND account_status NOT IN ('frozen', 'banned')
      RETURNING id, email
    `;

    if (updatedUsers.length === 0) {
      return NextResponse.json(
        { error: 'Account unavailable or not found' },
        { status: 403 }
      );
    }

    // 4. Consume the used token (and clear any stale tokens for this user)
    await sql`DELETE FROM password_reset_tokens WHERE user_id = ${reset.user_id}`;

    // 5. Clear any lingering login lockout counter for this IP on verified reset
    await redis.del(`login:attempts:${ipAddress}`);

    await logSecurityEvent({
      actionType: 'password_reset_success',
      endpoint: '/api/auth/reset-password',
      requestMethod: 'POST',
      responseStatus: 200,
      ipAddress,
      userAgent,
      details: { email: updatedUsers[0].email },
    });

    return NextResponse.json({
      success: true,
      message: 'Password reset successful',
    });
  } catch (err) {
    console.error('Reset password error:', err);
    const errorMessage =
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err instanceof Error
          ? err.message
          : 'Unknown error';
    return NextResponse.json(
      { error: errorMessage },
      { status: 500 }
    );
  }
}
