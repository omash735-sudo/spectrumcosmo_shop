import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { queryMany } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin || admin.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { notificationId } = await req.json();
    if (!notificationId) {
      return NextResponse.json({ error: 'Notification ID required' }, { status: 400 });
    }

    // Remove 'admin_' prefix if your frontend sends it (optional)
    const cleanId = String(notificationId).replace(/^admin_/, '');

    await queryMany`
      UPDATE notification_recipients
      SET is_read = TRUE, read_at = NOW()
      WHERE notification_id = ${cleanId}::uuid AND customer_id = ${admin.id}::uuid
    `;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to mark notification as read:', error);
    return NextResponse.json({ error: 'Failed to mark notification as read' }, { status: 500 });
  }
}
