import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { updateNotification } from '@/lib/notifications-admin';

export const dynamic = 'force-dynamic';

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    await updateNotification(id, { status: 'cancelled' });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to cancel notification:', error);
    return NextResponse.json({ error: 'Failed to cancel notification' }, { status: 500 });
  }
}
