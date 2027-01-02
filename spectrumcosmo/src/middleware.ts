import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

function isPublicAsset(pathname: string): boolean {
  return (
    pathname.startsWith('/_next/') ||
    pathname.includes('favicon') ||
    /\.(ico|png|jpg|jpeg|svg|webp|css|js|woff2?)$/i.test(pathname)
  );
}

export function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const { pathname } = request.nextUrl;

  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');

  if (isPublicAsset(pathname)) {
    return response;
  }

  const adminToken = request.cookies.get('admin_token')?.value;
  const userToken = request.cookies.get('user_token')?.value;

  if (pathname.startsWith('/api/admin/')) {
    if (pathname === '/api/admin/auth') return response;
    if (!adminToken) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  if (pathname.startsWith('/admin')) {
    if (pathname === '/admin/login') return response;
    if (!adminToken) {
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }
  }

  if (pathname.startsWith('/account') && !pathname.startsWith('/account/tracking')) {
    if (!userToken) {
      const authUrl = new URL('/auth', request.url);
      authUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(authUrl);
    }
  }

  return response;
}

export const config = {
  matcher: ['/admin/:path*', '/account/:path*', '/api/admin/:path*'],
};
