// app/api/admin/customers/route.ts
import { NextResponse } from 'next/server'
import { getAdminFromCookies } from '@/lib/auth'
import { getDb } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const admin = await getAdminFromCookies()
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const sql = getDb()

    const customers = await sql`
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.account_status,
        u.email_verified,
        u.email_verified_at,
        u.created_at,
        u.deleted_at,
        COUNT(o.id) AS total_orders,
        COALESCE(SUM(o.total_amount), 0) AS total_spent,
        MAX(o.created_at) AS last_order_date,
        CASE
          WHEN u.email_verified = TRUE THEN 'verified'
          WHEN u.email_verified = FALSE THEN 'pending'
          ELSE 'unknown'
        END as verification_status
      FROM users u
      LEFT JOIN orders o ON o.user_id = u.id
      WHERE u.deleted_at IS NULL
      GROUP BY
        u.id,
        u.name,
        u.email,
        u.phone,
        u.account_status,
        u.email_verified,
        u.email_verified_at,
        u.created_at,
        u.deleted_at
      ORDER BY u.created_at DESC
    `

    return NextResponse.json(customers)
  } catch (error) {
    console.error('Error fetching customers:', error)
    return NextResponse.json(
      { error: 'Failed to fetch customers', details: String(error) },
      { status: 500 }
    )
  }
}
