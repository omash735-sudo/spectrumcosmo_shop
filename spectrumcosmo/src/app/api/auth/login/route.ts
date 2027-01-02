import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { getDb } from '@/lib/db';
import { logSecurityEvent, isIPBlocked, recordFailedLogin } from '@/lib/security-logger';
import { setUserSessionCookie } from '@/lib/auth-cookie';
import {
  clearRateLimit,
  consumeCaptchaChallenge,
  getRateLimitAttempts,
  incrementRateLimit,
  issueCaptchaChallenge,
} from '@/lib/rate-limit-db';

interface LoginRequest {
  email: string;
  password: string;
  captchaToken?: string;
  captchaAnswer?: string;
}

interface LoginUserRow {
  id: string | number;
  name: string;
  email: string;
  password_hash: string | null;
  account_status: string | null;
  email_verified: boolean | null;
}

const LOGIN_CONFIG = {
  maxAttempts: 5,
  blockSeconds: 15 * 60,
};

function getMailer() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }
  const port = Number(process.env.SMTP_PORT || 587);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

function classifyError(err: unknown): { code: string; message: string } {
  const anyErr = err as { code?: string; cause?: { code?: string }; message?: string };
  const pgCode = anyErr?.code || anyErr?.cause?.code;

  if (pgCode === '42703') {
    return {
      code: 'DB_COLUMN_MISMATCH',
      message: 'Database schema column mismatch during sign-in.',
    };
  }
  if (pgCode === '42P01') {
    return {
      code: 'DB_TABLE_MISSING',
      message: 'Required authentication table is missing in Postgres.',
    };
  }
  if (pgCode === '28P01' || pgCode === 'ECONNREFUSED' || pgCode === 'ENOTFOUND') {
    return {
      code: 'DB_CONNECTION_ERROR',
      message: 'Unable to connect to the authentication database.',
    };
  }
  return {
    code: 'LOGIN_INTERNAL_ERROR',
    message: 'An unexpected error occurred. Please try again.',
  };
}

async function sendVerificationEmail(email: string, name: string, token: string) {
  const mailer = getMailer();
  if (!mailer) {
    console.warn('SMTP config missing; skipping verification email for', email);
    return;
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://spectrumcosmo.com';
  const verificationUrl = `${appUrl}/api/auth/verify-email?token=${token}`;

  await mailer.sendMail({
    from: `"SpectrumCosmo" <${process.env.SMTP_USER}>`,
    to: email,
    subject: 'Verify your email address - SpectrumCosmo',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
        <h2 style="color: #C96712; margin-bottom: 20px;">Welcome to SpectrumCosmo!</h2>
        <p style="font-size: 16px; color: #333;">Hello ${name || email},</p>
        <p style="font-size: 16px; color: #333;">Please click the link below to verify your email address:</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${verificationUrl}" style="background: #C96712; color: white; padding: 14px 28px; text-decoration: none; border-radius: 8px; display: inline-block; font-weight: bold;">
            Verify Email Address
          </a>
        </div>
        <p style="font-size: 14px; color: #666;">This link expires in 24 hours.</p>
      </div>
    `,
  });
}

async function createEmailVerification(userId: string | number) {
  const sql = getDb();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await sql`DELETE FROM email_verifications WHERE user_id = ${userId}`;
  await sql`
    INSERT INTO email_verifications (user_id, token, expires_at)
    VALUES (${userId}, ${token}, ${expiresAt})
  `;
  return token;
}

export async function POST(req: NextRequest) {
  const startTime = Date.now();
  const ipAddress =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  const userAgent = req.headers.get('user-agent') || 'unknown';
  let stage = 'init';

  try {
    stage = 'env_check';
    if (!process.env.JWT_SECRET) {
      console.error('Missing JWT_SECRET');
      return NextResponse.json(
        { error: 'Server auth configuration error', code: 'MISSING_JWT_SECRET', stage },
        { status: 500 }
      );
    }

    stage = 'ip_block_check';
    if (await isIPBlocked(ipAddress)) {
      return NextResponse.json({ error: 'Access denied. Please contact support.' }, { status: 403 });
    }

    stage = 'parse_body';
    const body = (await req.json().catch(() => null)) as LoginRequest | null;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const captchaToken = body?.captchaToken;
    const captchaAnswer = body?.captchaAnswer;

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    stage = 'rate_limit_check';
    const { attempts, retryAfterSeconds } = await getRateLimitAttempts('login', ipAddress);

    if (attempts >= LOGIN_CONFIG.maxAttempts) {
      const minutesLeft = Math.max(1, Math.ceil(retryAfterSeconds / 60));
      return NextResponse.json(
        { error: `Too many failed attempts. Please try again in ${minutesLeft} minutes.` },
        { status: 429 }
      );
    }

    stage = 'captcha_check';
    if (attempts >= 3) {
      if (!captchaToken || !captchaAnswer) {
        return NextResponse.json({ requiresCaptcha: true }, { status: 428 });
      }
      const validCaptcha = await consumeCaptchaChallenge(captchaToken, captchaAnswer);
      if (!validCaptcha) {
        return NextResponse.json({ error: 'Invalid CAPTCHA answer' }, { status: 400 });
      }
    }

    stage = 'user_query';
    const sql = getDb();
    const rows = (await sql`
      SELECT id, name, email, password_hash, account_status, email_verified
      FROM users
      WHERE email = ${email}
        AND (deleted_at IS NULL OR deleted_at > NOW())
    `) as LoginUserRow[];
    const user = rows[0];

    if (!user) {
      await incrementRateLimit('login', ipAddress, LOGIN_CONFIG.blockSeconds);
      await recordFailedLogin(email, ipAddress);
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    if (user.account_status === 'frozen' || user.account_status === 'banned') {
      return NextResponse.json(
        { error: `Account ${user.account_status}. Please contact support.` },
        { status: 403 }
      );
    }

    if (!user.password_hash) {
      return NextResponse.json(
        {
          error: 'This account uses Google sign-in. Please click "Continue with Google" instead.',
          useGoogle: true,
        },
        { status: 400 }
      );
    }

    stage = 'password_verify';
    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      await incrementRateLimit('login', ipAddress, LOGIN_CONFIG.blockSeconds);
      await recordFailedLogin(email, ipAddress);
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    stage = 'verification_check';
    if (!user.email_verified) {
      try {
        const token = await createEmailVerification(user.id);
        await sendVerificationEmail(user.email, user.name, token);
      } catch (emailError) {
        console.error('Failed to send verification email:', emailError);
      }
      return NextResponse.json(
        {
          error: 'Please verify your email before logging in. A new verification email has been sent.',
          needsVerification: true,
          email: user.email,
        },
        { status: 403 }
      );
    }

    stage = 'session_issue';
    await clearRateLimit('login', ipAddress);

    const numericUserId = Number(user.id);
    await logSecurityEvent({
      actionType: 'successful_login',
      endpoint: '/api/auth/login',
      requestMethod: 'POST',
      responseStatus: 200,
      ipAddress,
      userAgent,
      userId: Number.isFinite(numericUserId) ? numericUserId : undefined,
      details: {
        email: user.email,
        userIdRaw: String(user.id),
        duration: Date.now() - startTime,
      },
    });

    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: 'customer' },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    const response = NextResponse.json({
      success: true,
      user: { id: user.id, name: user.name, email: user.email },
    });
    setUserSessionCookie(response, token);
    return response;
  } catch (err) {
    const anyErr = err as { code?: string; cause?: { code?: string }; message?: string };
    const mapped = classifyError(err);
    console.error('Login error:', {
      stage,
      code: anyErr?.code || anyErr?.cause?.code,
      message: anyErr?.message,
    });
    return NextResponse.json(
      {
        error: mapped.message,
        code: mapped.code,
        stage,
        ...(process.env.NODE_ENV !== 'production' ? { detail: anyErr?.message } : {}),
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const challenge = await issueCaptchaChallenge();
    return NextResponse.json(challenge);
  } catch (err) {
    const anyErr = err as { code?: string; message?: string };
    const mapped = classifyError(err);
    console.error('Login CAPTCHA GET error:', { code: anyErr?.code, message: anyErr?.message });
    return NextResponse.json(
      { error: mapped.message, code: mapped.code, stage: 'captcha_issue' },
      { status: 500 }
    );
  }
}
