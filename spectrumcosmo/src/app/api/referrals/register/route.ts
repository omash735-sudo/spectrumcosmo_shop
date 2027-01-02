import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

function generateReferralCode(userId: string, name: string): string {
  const prefix = String(name || '')
    .substring(0, 3)
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  const shortId = String(userId).replace(/-/g, '').substring(0, 6).toUpperCase();
  return `${prefix || 'USER'}${shortId}`;
}

export async function POST(req: NextRequest) {
  try {
    const { userId, name } = await req.json();

    if (!userId) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    const sql = getDb();
    const normalizedUserId = String(userId).trim();

    const [existing] = await sql`
      SELECT id, referral_code
      FROM user_referrals
      WHERE user_id::text = ${normalizedUserId}
      LIMIT 1
    `;

    if (existing) {
      return NextResponse.json({
        success: true,
        exists: true,
        referralCode: existing.referral_code,
      });
    }

    const referralCode = generateReferralCode(normalizedUserId, name || 'USER');

    const [inserted] = await sql`
      INSERT INTO user_referrals (user_id, referral_code)
      VALUES (${normalizedUserId}::uuid, ${referralCode})
      ON CONFLICT (user_id) DO NOTHING
      RETURNING referral_code
    `;

    return NextResponse.json({
      success: true,
      referralCode: inserted?.referral_code || referralCode,
    });
  } catch (err: any) {
    console.error('Failed to create referral code:', err);
    return NextResponse.json(
      { error: err.message || 'Failed to create referral code' },
      { status: 500 }
    );
  }
}
