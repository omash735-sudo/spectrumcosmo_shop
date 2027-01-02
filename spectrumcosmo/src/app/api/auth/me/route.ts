import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedUser } from '@/lib/auth';
import { getDb } from '@/lib/db';

function noStoreJson(payload: unknown, status = 200) {
  const res = NextResponse.json(payload, { status });
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.headers.set('Pragma', 'no-cache');
  res.headers.set('Expires', '0');
  res.headers.set('Surrogate-Control', 'no-store');
  return res;
}

export async function GET(req: NextRequest) {
  try {
    const { user: userToken, error: authError } = await getVerifiedUser(req);
    if (authError || !userToken) {
      return noStoreJson({ user: null });
    }

    const sql = getDb();
    const [user] = await sql`
      SELECT
        id,
        name,
        email,
        phone,
        profile_image,
        is_admin,
        account_status,
        created_at
      FROM users
      WHERE id = ${userToken.id}
        AND (deleted_at IS NULL OR deleted_at > NOW())
        AND account_status NOT IN ('frozen', 'banned')
    `;

    if (!user) {
      return noStoreJson({ user: null });
    }

    const [subscription] = await sql`
      SELECT status
      FROM subscribers
      WHERE email = ${user.email}
      ORDER BY created_at DESC
      LIMIT 1
    `;

    return noStoreJson({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        profileImage: user.profile_image,
        isAdmin: user.is_admin || false,
        accountStatus: user.account_status,
        newsletter_subscribed: subscription?.status === 'confirmed',
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    console.error('Auth me error:', err);
    return noStoreJson({ user: null });
  }
}
