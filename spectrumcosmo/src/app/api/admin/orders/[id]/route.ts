import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import {
  updateOrderStatus,
  getStatusDisplayInfo,
  getOrderStatusHistory,
  getAllowedStatusTransitions,
} from '@/lib/order-status';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: orderId } = await params;
  const body = await req.json();
  const { status, trackingNumber, trackingNotes, adminNotes } = body;

  if (!status) {
    return NextResponse.json({ error: 'Status is required' }, { status: 400 });
  }

  const statusInfo = await getStatusDisplayInfo(status);
  if (!statusInfo) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }

  try {
    const result = await updateOrderStatus({
      orderId,
      newStatusSlug: status,
      adminNotes: adminNotes || trackingNotes,
      trackingNumber,
      trackingNotes,
      changedBy: 'admin',
      ipAddress: req.headers.get('x-forwarded-for') || 'unknown',
    });

    return NextResponse.json({
      success: true,
      order: result.order,
      statusInfo,
    });
  } catch (err) {
    console.error('Failed to update order status:', err);
    return NextResponse.json({ error: 'Failed to update order status' }, { status: 500 });
  }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();
    const { id: orderId } = await params;

    const [order] = await sql`
      SELECT 
        o.*, 
        o.custom_delivery_method,
        array_agg(DISTINCT oi.product_name) as items,
        string_agg(DISTINCT CONCAT(oi.product_name, ' x', oi.quantity), ', ') as items_list
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id::uuid
      WHERE o.id = ${orderId}::uuid
      GROUP BY o.id
    `;

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const statusInfo = await getStatusDisplayInfo(order.status);
    const history = await getOrderStatusHistory(orderId);
    const availableStatuses = await getAllowedStatusTransitions(order.status);

    return NextResponse.json({
      order,
      statusInfo,
      history,
      availableStatuses,
    });
  } catch (err) {
    console.error('Failed to fetch order status:', err);
    return NextResponse.json({ error: 'Failed to fetch order status' }, { status: 500 });
  }
}
