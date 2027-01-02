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

const LOGIN_CONFIG = {
  maxAttempts: 5,
  blockSeconds: 15 * 60,
};

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

async function sendVerificationEmail(email: string, name: string, token: string) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://spectrumcosmo.com';
  const verificationUrl = `${appUrl}/api/auth/verify-email?token=${token}`;

  await transporter.sendMail({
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

async function createEmailVerification(userId: string) {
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

  try {
    if (!process.env.JWT_SECRET) {
      console.error('Missing JWT_SECRET');
      return NextResponse.json({ error: 'Server auth configuration error' }, { status: 500 });
    }

    if (await isIPBlocked(ipAddress)) {
      return NextResponse.json({ error: 'Access denied. Please contact support.' }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as LoginRequest | null;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const captchaToken = body?.captchaToken;
    const captchaAnswer = body?.captchaAnswer;

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const { attempts, retryAfterSeconds } = await getRateLimitAttempts('login', ipAddress);

    if (attempts >= LOGIN_CONFIG.maxAttempts) {
      const minutesLeft = Math.max(1, Math.ceil(retryAfterSeconds / 60));
      return NextResponse.json(
        { error: `Too many failed attempts. Please try again in ${minutesLeft} minutes.` },
        { status: 429 }
      );
    }

    if (attempts >= 3) {
      if (!captchaToken || !captchaAnswer) {
        return NextResponse.json({ requiresCaptcha: true }, { status: 428 });
      }
      const validCaptcha = await consumeCaptchaChallenge(captchaToken, captchaAnswer);
      if (!validCaptcha) {
        return NextResponse.json({ error: 'Invalid CAPTCHA answer' }, { status: 400 });
      }
    }

    const sql = getDb();
    const [user] = await sql`
      SELECT id, name, email, password_hash, account_status, email_verified
      FROM users
      WHERE email = ${email}
        AND (deleted_at IS NULL OR deleted_at > NOW())
    `;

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

    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      await incrementRateLimit('login', ipAddress, LOGIN_CONFIG.blockSeconds);
      await recordFailedLogin(email, ipAddress);
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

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

    await clearRateLimit('login', ipAddress);
    await logSecurityEvent({
      actionType: 'successful_login',
      endpoint: '/api/auth/login',
      requestMethod: 'POST',
      responseStatus: 200,
      ipAddress,
      userAgent,
      userId: user.id,
      details: { email: user.email, duration: Date.now() - startTime },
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
    console.error('Login error:', err);
    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again.' },
      { status: 500 }
    );
  }
}

export async function GET() {
  const challenge = await issueCaptchaChallenge();
  return NextResponse.json(challenge);
}
