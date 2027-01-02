import { NextRequest, NextResponse } from 'next/server';

const CONFIGURED_DOMAIN = process.env.COOKIE_DOMAIN?.trim().replace(/^\./, '') || '';

function resolveCookieDomain(req?: NextRequest): string | undefined {
  if (!CONFIGURED_DOMAIN) return undefined;
  const hostHeader = req?.headers.get('x-forwarded-host') || req?.headers.get('host') || '';
  const hostname = hostHeader.split(':')[0]?.trim().toLowerCase();

  if (!hostname) return undefined;
  if (hostname === CONFIGURED_DOMAIN || hostname.endsWith(`.${CONFIGURED_DOMAIN}`)) {
    return `.${CONFIGURED_DOMAIN}`;
  }
  // Do not set a custom domain on vercel.app / localhost previews or cookies will be dropped
  return undefined;
}

export function setUserSessionCookie(
  response: NextResponse,
  token: string,
  req?: NextRequest
) {
  const domain = resolveCookieDomain(req);
  response.cookies.set('user_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 7,
    path: '/',
    ...(domain ? { domain } : {}),
  });
}
