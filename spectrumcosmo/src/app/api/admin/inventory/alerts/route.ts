// app/api/admin/inventory/alerts/route.ts
import { NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb, queryAsArray } from '@/lib/db';

export const dynamic = 'force-dynamic';

interface InventoryAlert {
  product_id: string;
  product_name: string;
  stock_quantity: number;
  low_stock_threshold: number | null;
  alert_type: 'out' | 'critical' | 'low' | null;
}

export async function GET() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const sql = getDb();

    // Use queryAsArray to get a proper array
    const alerts = await queryAsArray<InventoryAlert>`
      SELECT
        p.id as product_id,
        p.name as product_name,
        p.stock_quantity,
        p.low_stock_threshold,
        CASE
          WHEN p.stock_quantity = 0 THEN 'out'
          WHEN p.stock_quantity <= p.low_stock_threshold AND p.stock_quantity <= 3 THEN 'critical'
          WHEN p.stock_quantity <= p.low_stock_threshold THEN 'low'
          ELSE NULL
        END as alert_type
      FROM products p
      WHERE p.status = 'in_stock'
        AND (
          p.stock_quantity = 0
          OR p.stock_quantity <= p.low_stock_threshold
        )
      ORDER BY
        CASE
          WHEN p.stock_quantity = 0 THEN 1
          WHEN p.stock_quantity <= 3 THEN 2
          ELSE 3
        END,
        p.stock_quantity ASC
    `;

    const summary = {
      out_of_stock: alerts.filter((a) => a.alert_type === 'out').length,
      critical: alerts.filter((a) => a.alert_type === 'critical').length,
      low: alerts.filter((a) => a.alert_type === 'low').length,
      total_alerts: alerts.length,
    };

    return NextResponse.json({ success: true, summary, alerts });
  } catch (err) {
    console.error('Failed to fetch stock alerts:', err);
    const errorMessage =
      process.env.NODE_ENV === 'production'
        ? 'Internal server error'
        : err instanceof Error
          ? err.message
          : 'Unknown error';
    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
