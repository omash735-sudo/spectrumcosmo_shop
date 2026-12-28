import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from './db';
import { AdminPayload, UserPayload } from './types';

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set and at least 32 characters');
  }
  return secret;
}

export function signAdminToken(payload: AdminPayload): string {
  return jwt.sign({ ...payload, role: 'admin' }, getJwtSecret(), { expiresIn: '24h' });
}

export function verifyAdminToken(token: string): AdminPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret()) as AdminPayload;
    if (decoded.role !== 'admin') return null;
    return decoded;
  } catch {
    return null;
  }
}

export function getAdminFromRequest(req: NextRequest): AdminPayload | null {
  const token = req.cookies.get('admin_token')?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export async function getAdminFromCookies(): Promise<AdminPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get('admin_token')?.value;
  if (!token) return null;
  return verifyAdminToken(token);
}

export function signUserToken(payload: UserPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

export function verifyUserToken(token: string): UserPayload | null {
  try {
    return jwt.verify(token, getJwtSecret()) as UserPayload;
  } catch {
    return null;
  }
}

export function getUserFromRequest(req: NextRequest): UserPayload | null {
  const token = req.cookies.get('user_token')?.value;
  if (!token) return null;
  return verifyUserToken(token);
}

export async function getVerifiedUser(req: NextRequest): Promise<{ user: any; error: NextResponse | null }> {
  const payload = getUserFromRequest(req);
  if (!payload) {
    return { user: null, error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const sql = getDb();
  const rows = await sql`
    SELECT id, email, full_name
    FROM users
    WHERE id = ${String(payload.id)}::uuid
    LIMIT 1
  `;
  const user = rows?.[0] || null;
  if (!user) {
    return { user: null, error: NextResponse.json({ error: 'User not found' }, { status: 404 }) };
  }
  return { user, error: null };
}

export async function getVerifiedAdmin(req: NextRequest): Promise<{ admin: any; error: NextResponse | null }> {
  const payload = getAdminFromRequest(req);
  if (!payload) {
    return { admin: null, error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  }

  const sql = getDb();
  const rows = await sql`
    SELECT id, username, role
    FROM admins
    WHERE id = ${String(payload.id)}::uuid
    LIMIT 1
  `;
  const admin = rows?.[0] || null;
  if (!admin) {
    return { admin: null, error: NextResponse.json({ error: 'Admin not found' }, { status: 401 }) };
  }
  return { admin, error: null };
}
