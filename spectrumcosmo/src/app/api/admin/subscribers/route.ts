// app/api/admin/subscribers/route.ts
import { NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();
    const subscribers = await sql`
      SELECT 
        id, 
        email, 
        name, 
        status, 
        preferences,
        confirmed_at, 
        unsubscribed_at, 
        created_at
      FROM subscribers
      ORDER BY created_at DESC
    `;

    return NextResponse.json(subscribers);
  } catch (error) {
    console.error('Error fetching subscribers:', error);
    return NextResponse.json(
      { error: 'Failed to fetch subscribers' },
      { status: 500 }
    );
  }
}
