// app/api/admin/login/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { signAdminToken } from '@/lib/auth';
import { getDb } from '@/lib/db';
import bcrypt from 'bcryptjs';

export const dynamic = 'force-dynamic';

interface AdminUser {
  id: string;
  name: string;
  username: string;
  email: string;
  password_hash: string;
  is_admin: boolean;
  account_status: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawUsername = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!rawUsername || !password) {
      return NextResponse.json({ error: 'Username and password required' }, { status: 400 });
    }

    const sql = getDb();

    const result = await sql`
      SELECT id, name, username, email, password_hash, is_admin, account_status 
      FROM users 
      WHERE (LOWER(username) = LOWER(${rawUsername}) OR LOWER(email) = LOWER(${rawUsername}))
        AND is_admin = true
      LIMIT 1
    `;

    // Cast to array to satisfy TypeScript (Neon returns a union type)
    const users = result as AdminUser[];

    if (users.length === 0) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const admin = users[0];

    if (admin.account_status === 'frozen') {
      return NextResponse.json({ error: 'Account frozen. Contact support.' }, { status: 403 });
    }
    if (admin.account_status === 'banned') {
      return NextResponse.json({ error: 'Account banned. Contact support.' }, { status: 403 });
    }

    const passwordValid = await bcrypt.compare(password, admin.password_hash);
    if (!passwordValid) {
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const token = await signAdminToken({
      id: admin.id,
      username: admin.username,
      email: admin.email,
      role: 'admin',
    });

    const response = NextResponse.json({
      success: true,
      admin: {
        id: admin.id,
        name: admin.name || admin.username,
        email: admin.email,
        username: admin.username,
      },
    });

    response.cookies.set('admin_token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24,
      path: '/',
    });

    return response;
  } catch (err) {
    console.error('Admin login error:', err);
    return NextResponse.json({ error: 'Failed to sign in' }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set('admin_token', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
  });
  return response;
}
