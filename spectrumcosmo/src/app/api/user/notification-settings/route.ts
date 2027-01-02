// app/api/notification-settings/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { getVerifiedUser } from '@/lib/auth'
import { getDb } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req)
  if (error || !user?.id) {
    return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const userId = String(user.id)

  const body = await req.json().catch(() => null)
  const orderUpdates = Boolean(body?.orderUpdates)
  const promotions = Boolean(body?.promotions)

  const db = getDb()

  await db`
    UPDATE users
    SET notification_preferences = ${JSON.stringify({ orderUpdates, promotions })}::jsonb
    WHERE id = ${userId}::uuid
  `

  return NextResponse.json({ success: true })
}
