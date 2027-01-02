import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { logSecurityEvent } from '@/lib/security-logger';
import {
  getRateLimitAttempts,
  incrementRateLimit,
} from '@/lib/rate-limit-db';

const RATE_LIMIT_WINDOW = 60; // 1 minute in seconds
const RATE_LIMIT_MAX = 10; // 10 requests per minute

interface CheckEmailRow {
  id: string | number;
}

function classifyError(err: unknown): { code: string; message: string } {
  const anyErr = err as { code?: string; cause?: { code?: string }; message?: string };
  const pgCode = anyErr?.code || anyErr?.cause?.code;

  if (pgCode === '42703') {
    return { code: 'DB_COLUMN_MISMATCH', message: 'Database schema column mismatch.' };
  }
  if (pgCode === '42P01') {
    return { code: 'DB_TABLE_MISSING', message: 'Required database table is missing.' };
  }
  if (pgCode === '28P01' || pgCode === 'ECONNREFUSED' || pgCode === 'ENOTFOUND') {
    return { code: 'DB_CONNECTION_ERROR', message: 'Database connection failed.' };
  }
  return { code: 'CHECK_EMAIL_ERROR', message: 'Internal server error' };
}

export async function GET(request: NextRequest) {
  const startTime = Date.now();
  const ipAddress =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';
  const userAgent = request.headers.get('user-agent') || 'unknown';
  let stage = 'init';

  try {
    stage = 'parse_query';
    const rawEmail = request.nextUrl.searchParams.get('email');
    const email = rawEmail ? rawEmail.trim().toLowerCase() : '';

    if (!email) {
      await logSecurityEvent({
        actionType: 'check_email_failed',
        endpoint: '/api/auth/check-email',
        requestMethod: 'GET',
        responseStatus: 400,
        ipAddress,
        userAgent,
        details: { reason: 'Email is required' },
      });
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      await logSecurityEvent({
        actionType: 'check_email_failed',
        endpoint: '/api/auth/check-email',
        requestMethod: 'GET',
        responseStatus: 400,
        ipAddress,
        userAgent,
        details: { email, reason: 'Invalid email format' },
      });
      return NextResponse.json({ error: 'Invalid email format' }, { status: 400 });
    }

    stage = 'rate_limit_check';
    const current = await getRateLimitAttempts('check-email', ipAddress);
    if (current.attempts >= RATE_LIMIT_MAX) {
      const secondsLeft = Math.max(1, current.retryAfterSeconds);

      await logSecurityEvent({
        actionType: 'rate_limited',
        endpoint: '/api/auth/check-email',
        requestMethod: 'GET',
        responseStatus: 429,
        ipAddress,
        userAgent,
        details: {
          endpoint: 'check-email',
          attempts: current.attempts,
          secondsLeft,
        },
      });

      return NextResponse.json(
        { error: `Too many requests. Please try again in ${secondsLeft} seconds.` },
        {
          status: 429,
          headers: {
            'Retry-After': String(secondsLeft),
          },
        }
      );
    }

    stage = 'rate_limit_increment';
    await incrementRateLimit('check-email', ipAddress, RATE_LIMIT_WINDOW);

    stage = 'db_query';
    const sql = getDb();
    const rows = (await sql`
      SELECT id
      FROM users
      WHERE email = ${email}
        AND (deleted_at IS NULL OR deleted_at > NOW())
      LIMIT 1
    `) as CheckEmailRow[];
    const user = rows[0];

    await logSecurityEvent({
      actionType: 'check_email_success',
      endpoint: '/api/auth/check-email',
      requestMethod: 'GET',
      responseStatus: 200,
      ipAddress,
      userAgent,
      details: {
        email,
        exists: Boolean(user),
        duration: Date.now() - startTime,
      },
    });

    return NextResponse.json({
      exists: Boolean(user),
    });
  } catch (err) {
    const anyErr = err as { code?: string; cause?: { code?: string }; message?: string };
    const mapped = classifyError(err);
    const errorMessage = anyErr?.message || 'Unknown error';
    console.error('Check email error:', {
      stage,
      code: anyErr?.code || anyErr?.cause?.code,
      message: errorMessage,
    });

    try {
      await logSecurityEvent({
        actionType: 'check_email_error',
        endpoint: '/api/auth/check-email',
        requestMethod: 'GET',
        responseStatus: 500,
        ipAddress,
        userAgent,
        details: { stage, code: mapped.code, error: errorMessage },
      });
    } catch (logErr) {
      console.error('Failed to log check-email error:', logErr);
    }

    return NextResponse.json(
      {
        error: mapped.message,
        code: mapped.code,
        stage,
        ...(process.env.NODE_ENV !== 'production' ? { detail: errorMessage } : {}),
      },
      { status: 500 }
    );
  }
}
