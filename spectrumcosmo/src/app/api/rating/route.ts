// app/api/rating/route.ts
import { NextRequest, NextResponse } from 'next/server'
import { getVerifiedUser } from '@/lib/auth'
import { getDb } from '@/lib/db'

export const dynamic = 'force-dynamic'

async function requireUser(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req)
  if (error || !user?.id) {
    return {
      user: null,
      userId: null,
      error: error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    }
  }
  return { user, userId: String(user.id), error: null }
}

export async function POST(req: NextRequest) {
  const { userId, error } = await requireUser(req)
  if (error || !userId) return error!

  const body = await req.json().catch(() => null)
  const stars = Number(body?.stars)
  const comment = typeof body?.comment === 'string' ? body.comment.trim() || null : null

  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    return NextResponse.json({ error: 'Invalid rating' }, { status: 400 })
  }

  const db = getDb()
  await db`
    INSERT INTO ratings (id, user_id, stars, comment)
    VALUES (gen_random_uuid(), ${userId}::uuid, ${stars}, ${comment})
  `

  return NextResponse.json({ success: true })
}

export async function GET(req: NextRequest) {
  const { user, error } = await requireUser(req)
  if (error || !user) return error!

  // Optional: uncomment once admin role check is wired up so emails aren't exposed to all users
  // if (!user.is_admin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const db = getDb()
  const ratings = await db`
    SELECT r.*, u.name, u.email
    FROM ratings r
    JOIN users u ON r.user_id = u.id
    ORDER BY r.created_at DESC
  `
  return NextResponse.json(ratings)
}
