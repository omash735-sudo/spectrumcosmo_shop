import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedUser } from '@/lib/auth';
import { queryMany } from '@/lib/db';
import {
  getUserNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from '@/lib/notifications';

export const dynamic = 'force-dynamic';

async function requireUserId(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req);
  if (error || !user?.id) {
    return {
      userId: null,
      error: error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  return { userId: String(user.id), error: null };
}

export async function GET(req: NextRequest) {
  const { userId, error } = await requireUserId(req);
  if (error || !userId) return error!;

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '20', 10) || 20, 1), 100);
  const offset = Math.max(parseInt(searchParams.get('offset') || '0', 10) || 0, 0);

  const userNotifications = await getUserNotifications(userId, limit, offset);
  const userUnreadCount = await getUnreadNotificationCount(userId);

  const adminNotifications = await queryMany`
    SELECT 
      n.id,
      n.title,
      n.body as message,
      'admin' as type,
      n.icon_name,
      COALESCE(n.sent_at, n.created_at) as created_at,
      COALESCE(r.is_read, FALSE) as is_read,
      '/account/notifications' as action_url,
      'View Details' as action_label
    FROM admin_notifications n
    LEFT JOIN notification_recipients r
      ON r.notification_id = n.id AND r.customer_id = ${userId}::uuid
    WHERE n.status = 'sent'
      AND (r.customer_id IS NOT NULL OR n.audience_type = 'all')
    ORDER BY COALESCE(n.sent_at, n.created_at) DESC
    LIMIT ${limit} OFFSET ${offset}
  `;

  const adminUnreadResult = await queryMany`
    SELECT COUNT(*) as count
    FROM notification_recipients r
    JOIN admin_notifications n ON n.id = r.notification_id
    WHERE r.customer_id = ${userId}::uuid
      AND r.is_read = FALSE
      AND n.status = 'sent'
  `;
  const adminUnreadCount = Number(adminUnreadResult[0]?.count) || 0;

  const formattedUser = userNotifications.map((n: any) => ({
    id: n.id,
    title: n.title,
    message: n.message,
    type: n.type,
    icon_name: n.icon_name || 'bell',
    created_at: n.created_at,
    is_read: n.is_read,
    action_url: n.action_url,
    action_label: n.action_label,
  }));

  const formattedAdmin = adminNotifications.map((n: any) => ({
    id: `admin_${n.id}`,
    title: n.title,
    message: n.message,
    type: n.type,
    icon_name: n.icon_name || 'bell',
    created_at: n.created_at,
    is_read: Boolean(n.is_read),
    action_url: n.action_url,
    action_label: n.action_label,
  }));

  const allNotifications = [...formattedUser, ...formattedAdmin];
  allNotifications.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const paginated = allNotifications.slice(offset, offset + limit);
  const totalUnread = userUnreadCount + adminUnreadCount;

  return NextResponse.json({
    notifications: paginated,
    unreadCount: totalUnread,
    hasMore: paginated.length === limit,
  });
}

export async function PATCH(req: NextRequest) {
  const { userId, error } = await requireUserId(req);
  if (error || !userId) return error!;

  const { notificationId, markAll } = await req.json();

  if (markAll) {
    await markAllNotificationsAsRead(userId);
    await queryMany`
      UPDATE notification_recipients
      SET is_read = TRUE, read_at = NOW()
      WHERE customer_id = ${userId}::uuid AND is_read = FALSE
    `;
    return NextResponse.json({ success: true, markAll: true });
  }

  if (notificationId) {
    if (typeof notificationId === 'number' || !isNaN(Number(notificationId))) {
      await markNotificationAsRead(Number(notificationId), userId);
    } else if (typeof notificationId === 'string' && notificationId.startsWith('admin_')) {
      const uuid = notificationId.replace('admin_', '');
      await queryMany`
        UPDATE notification_recipients
        SET is_read = TRUE, read_at = NOW()
        WHERE notification_id = ${uuid}::uuid AND customer_id = ${userId}::uuid
      `;
    } else {
      await queryMany`
        UPDATE notification_recipients
        SET is_read = TRUE, read_at = NOW()
        WHERE notification_id = ${notificationId}::uuid AND customer_id = ${userId}::uuid
      `;
    }
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const { userId, error } = await requireUserId(req);
  if (error || !userId) return error!;

  await queryMany`DELETE FROM user_notifications WHERE user_id = ${userId}::uuid`;
  await queryMany`DELETE FROM notification_recipients WHERE customer_id = ${userId}::uuid`;

  return NextResponse.json({ success: true });
}
