import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function redirectToCanonicalLogin(req: NextRequest) {
  const target = new URL('/api/admin/login', req.url);
  // 307/308 preserve POST method and body; 308 is permanent
  return NextResponse.redirect(target, { status: 308 });
}

export async function POST(req: NextRequest) {
  return redirectToCanonicalLogin(req);
}

export async function DELETE(req: NextRequest) {
  return redirectToCanonicalLogin(req);
}
