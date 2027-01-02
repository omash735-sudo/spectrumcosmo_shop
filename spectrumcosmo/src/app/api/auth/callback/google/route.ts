import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { setUserSessionCookie } from '@/lib/auth-cookie';

function resolveBaseUrl(req: NextRequest): string {
  const configured =
    process.env.NEXTAUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    new URL(req.url).origin;
  return configured.replace(/\/+$/, '');
}

function createOAuthClient(baseUrl: string): OAuth2Client {
  return new OAuth2Client(
    process.env.AUTH_GOOGLE_ID!,
    process.env.AUTH_GOOGLE_SECRET!,
    `${baseUrl}/api/auth/callback/google`
  );
}

function allowedAudiences(): string[] {
  return [
    process.env.AUTH_GOOGLE_ID,
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    ...(process.env.AUTH_GOOGLE_EXTRA_CLIENT_IDS || '').split(','),
  ]
    .map((s) => (s || '').trim())
    .filter(Boolean);
}

class GoogleAuthError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

interface GoogleProfile {
  email: string;
  name: string;
}

async function profileFromIdToken(client: OAuth2Client, idToken: string): Promise<GoogleProfile> {
  const ticket = await client.verifyIdToken({
    idToken,
    audience: allowedAudiences(),
  });
  const payload = ticket.getPayload();
  if (!payload || !payload.email) {
    throw new GoogleAuthError('Invalid Google account data', 401);
  }
  if (payload.email_verified !== true) {
    throw new GoogleAuthError('Google email is not verified', 401);
  }
  return { email: payload.email, name: payload.name || payload.email };
}

async function profileFromAccessToken(accessToken: string): Promise<GoogleProfile> {
  const signal = () => AbortSignal.timeout(8000);

  const infoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
    { signal: signal() }
  );
  if (!infoRes.ok) throw new GoogleAuthError('Invalid Google token', 401);
  const info = await infoRes.json();
  const audience = info.aud || info.azp;
  if (!audience || !allowedAudiences().includes(audience)) {
    throw new GoogleAuthError('Google token was not issued for this app', 401);
  }

  const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: signal(),
  });
  if (!userRes.ok) throw new GoogleAuthError('Invalid Google token', 401);
  const u = await userRes.json();

  if (!u.email) throw new GoogleAuthError('Invalid Google account data', 401);
  const verified = u.email_verified === true || u.email_verified === 'true';
  if (!verified) throw new GoogleAuthError('Google email is not verified', 401);
  if (info.email && String(info.email).toLowerCase() !== String(u.email).toLowerCase()) {
    throw new GoogleAuthError('Invalid Google token', 401);
  }

  return { email: u.email, name: u.name || u.email };
}

async function findOrCreateUser(profile: GoogleProfile) {
  const sql = getDb();
  const email = profile.email.trim().toLowerCase();

  const [existing] = await sql`
    SELECT id, name, account_status
    FROM users
    WHERE email = ${email}
      AND (deleted_at IS NULL OR deleted_at > NOW())
  `;

  if (existing) {
    if (existing.account_status === 'frozen' || existing.account_status === 'banned') {
      throw new GoogleAuthError(`Account ${existing.account_status}`, 403);
    }
    await sql`
      UPDATE users
      SET email_verified = true
      WHERE id = ${existing.id} AND email_verified IS NOT TRUE
    `;
    return { id: existing.id, name: existing.name, email };
  }

  const [created] = await sql`
    INSERT INTO users (email, name, email_verified, created_at, account_status)
    VALUES (${email}, ${profile.name}, true, NOW(), 'active')
    RETURNING id, name
  `;
  return { id: created.id, name: created.name, email };
}

function signSession(user: { id: string; name: string; email: string }): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('Missing JWT_SECRET');
  }
  return jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: 'customer' },
    secret,
    { expiresIn: '7d' }
  );
}

export async function GET(req: NextRequest) {
  const base = resolveBaseUrl(req);
  const fail = (reason: string) =>
    NextResponse.redirect(new URL(`/auth?error=${reason}`, base));

  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');

    if (url.searchParams.get('error')) {
      console.error('Google OAuth provider error:', url.searchParams.get('error'));
      return fail('google_auth_failed');
    }
    if (!code) {
      return fail('no_code');
    }

    const client = createOAuthClient(base);
    const { tokens } = await client.getToken(code);
    if (!tokens.id_token) {
      console.error('Google OAuth token exchange missing id_token');
      return fail('callback_failed');
    }

    const profile = await profileFromIdToken(client, tokens.id_token);
    const user = await findOrCreateUser(profile);

    const response = NextResponse.redirect(new URL('/account?auth=google', base));
    setUserSessionCookie(response, signSession(user));
    return response;
  } catch (error) {
    console.error('Google OAuth GET callback error:', error);
    if (error instanceof GoogleAuthError) {
      return fail(error.status === 403 ? 'google_auth_failed' : 'callback_failed');
    }
    return fail('callback_failed');
  }
}

export async function POST(req: NextRequest) {
  const base = resolveBaseUrl(req);
  try {
    const body = await req.json().catch(() => ({}));
    const idToken = typeof body?.idToken === 'string' ? body.idToken : '';
    const accessToken = typeof body?.accessToken === 'string' ? body.accessToken : '';

    if (!idToken && !accessToken) {
      return NextResponse.json({ error: 'Invalid sign-in request' }, { status: 400 });
    }

    const client = createOAuthClient(base);
    const profile = idToken
      ? await profileFromIdToken(client, idToken)
      : await profileFromAccessToken(accessToken);
    const user = await findOrCreateUser(profile);

    const response = NextResponse.json(
      { success: true, user: { id: user.id, email: user.email, name: user.name } },
      { status: 200 }
    );
    setUserSessionCookie(response, signSession(user));
    return response;
  } catch (error) {
    console.error('Google OAuth POST error:', error);
    if (error instanceof GoogleAuthError) {
      return NextResponse.json(
        {
          error:
            error.status === 403
              ? `${error.message}. Please contact support.`
              : 'Google sign-in failed',
        },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: 'Google sign-in failed. Please try again.' },
      { status: 500 }
    );
  }
}
