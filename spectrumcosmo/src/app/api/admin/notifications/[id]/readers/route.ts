import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getRecipientsByNotification } from '@/lib/notifications-admin';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const { read, unread } = await getRecipientsByNotification(id);
    return NextResponse.json({ read, unread });
  } catch (error) {
    console.error('Failed to fetch notification readers:', error);
    return NextResponse.json({ error: 'Failed to fetch readers' }, { status: 500 });
  }
}
