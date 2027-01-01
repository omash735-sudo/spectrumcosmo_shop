import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import {
  getNotificationsByStatus,
  createNotification,
  updateNotification,
  deleteNotification,
} from '@/lib/notifications-admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const drafts = await getNotificationsByStatus('draft');
    return NextResponse.json({ drafts });
  } catch (error) {
    console.error('Failed to fetch notification drafts:', error);
    return NextResponse.json({ error: 'Failed to fetch drafts' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const {
      title,
      body: messageBody,
      icon_name,
      audience_type,
      specific_customer_ids,
    } = await req.json();

    if (!title || !messageBody) {
      return NextResponse.json({ error: 'Title and message required' }, { status: 400 });
    }

    const notificationId = await createNotification({
      title,
      body: messageBody,
      icon_name: icon_name || 'bell',
      audience_type,
      specific_customer_ids:
        audience_type === 'specific' ? specific_customer_ids : undefined,
      status: 'draft',
      sent_by: 'spectrumcosmo team',
    });

    return NextResponse.json({ success: true, notificationId });
  } catch (error) {
    console.error('Failed to create notification draft:', error);
    return NextResponse.json({ error: 'Failed to create draft' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const {
      id,
      title,
      body: messageBody,
      icon_name,
      audience_type,
      specific_customer_ids,
    } = await req.json();

    if (!id) {
      return NextResponse.json({ error: 'Notification ID required' }, { status: 400 });
    }

    await updateNotification(id, {
      title,
      body: messageBody,
      icon_name: icon_name || 'bell',
      audience_type,
      specific_customer_ids,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to update notification draft:', error);
    return NextResponse.json({ error: 'Failed to update draft' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Notification ID required' }, { status: 400 });
    }

    await deleteNotification(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete notification draft:', error);
    return NextResponse.json({ error: 'Failed to delete draft' }, { status: 500 });
  }
}
