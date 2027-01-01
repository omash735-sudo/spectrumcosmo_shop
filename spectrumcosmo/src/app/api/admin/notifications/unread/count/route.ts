import { NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { queryMany } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin || admin.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const result = await queryMany`
      SELECT COUNT(*) as count
      FROM notification_recipients r
      JOIN admin_notifications n ON n.id = r.notification_id
      WHERE r.customer_id = ${admin.id}::uuid
        AND r.is_read = FALSE
        AND n.status = 'sent'
    `;
    return NextResponse.json({ count: Number(result[0]?.count) || 0 });
  } catch (error) {
    console.error('Failed to fetch unread notification count:', error);
    return NextResponse.json({ error: 'Failed to fetch unread count' }, { status: 500 });
  }
}
