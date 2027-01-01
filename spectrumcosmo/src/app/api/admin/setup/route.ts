// app/api/admin/setup/route.ts
import { NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb, queryAsArray } from '@/lib/db';
import bcrypt from 'bcryptjs';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const sql = getDb();

    // 1. Create admins table if not exists
    await sql`
      CREATE TABLE IF NOT EXISTS admins (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `;

    // 2. Check if any admin already exists
    const existingAdmins = await queryAsArray<{ id: string }>`
      SELECT id FROM admins LIMIT 1
    `;

    if (existingAdmins.length > 0) {
      const admin = await getAdminFromCookies();
      if (!admin) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }

      return NextResponse.json({
        message: 'Table exists and admin is already initialized.',
      });
    }

    // Bootstrap initial admin only when no admin rows exist yet
    const initialPassword = process.env.ADMIN_INITIAL_PASSWORD || 'SpectrumAdmin2024!';
    const hash = await bcrypt.hash(initialPassword, 10);
    await sql`
      INSERT INTO admins (username, password_hash)
      VALUES ('admin', ${hash})
      ON CONFLICT (username) DO NOTHING
    `;

    return NextResponse.json({
      message: 'Table created and default admin user initialized! You can now log in.',
    });
  } catch (err) {
    console.error('Admin setup error:', err);
    return NextResponse.json({ error: 'Failed to initialize admin setup' }, { status: 500 });
  }
}
