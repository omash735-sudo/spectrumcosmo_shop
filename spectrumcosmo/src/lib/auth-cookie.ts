import { NextResponse } from 'next/server';

const CONFIGURED_DOMAIN = process.env.COOKIE_DOMAIN?.trim() || undefined;

export function setUserSessionCookie(response: NextResponse, token: string) {
  response.cookies.set('user_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
    path: '/',
    ...(CONFIGURED_DOMAIN ? { domain: CONFIGURED_DOMAIN } : {}),
  });
}
