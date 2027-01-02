import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

const REWARD_THRESHOLDS = [5, 10, 20];

export async function POST(req: NextRequest) {
  try {
    const { referralCode, referredUserId, orderId, ipAddress } = await req.json();

    const normalizedCode = String(referralCode || '').trim().toUpperCase();
    if (!normalizedCode) {
      return NextResponse.json({ error: 'Referral code required' }, { status: 400 });
    }

    const sql = getDb();

    const [referrer] = await sql`
      SELECT user_id::text AS user_id
      FROM user_referrals
      WHERE UPPER(referral_code) = ${normalizedCode}
      LIMIT 1
    `;

    if (!referrer) {
      return NextResponse.json({ error: 'Invalid referral code' }, { status: 404 });
    }

    if (referredUserId && String(referrer.user_id) === String(referredUserId)) {
      return NextResponse.json({ error: 'Cannot refer yourself' }, { status: 400 });
    }

    if (orderId) {
      const [existingOrder] = await sql`
        SELECT id
        FROM referral_tracking
        WHERE order_id::text = ${String(orderId)}
        LIMIT 1
      `;
      if (existingOrder) {
        return NextResponse.json({
          success: true,
          trackingId: existingOrder.id,
          duplicate: true,
        });
      }
    }

    const [tracking] = await sql`
      INSERT INTO referral_tracking (
        referrer_user_id,
        referred_user_id,
        order_id,
        status,
        ip_address
      )
      VALUES (
        ${referrer.user_id}::uuid,
        ${referredUserId ? String(referredUserId) : null}::uuid,
        ${orderId ? String(orderId) : null}::uuid,
        'pending',
        ${ipAddress || null}
      )
      RETURNING id
    `;

    return NextResponse.json({ success: true, trackingId: tracking.id });
  } catch (err: any) {
    console.error('Failed to track referral:', err);
    return NextResponse.json({ error: err.message || 'Failed to track referral' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { orderId, status } = await req.json();

    if (!orderId || !status) {
      return NextResponse.json({ error: 'Order ID and status required' }, { status: 400 });
    }

    const normalizedStatus = String(status).toLowerCase();
    if (!['pending', 'completed', 'cancelled'].includes(normalizedStatus)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
    }

    const sql = getDb();

    // Only transition into 'completed' once so webhook retries cannot double-count
    const [tracking] = await sql`
      UPDATE referral_tracking
      SET
        status = ${normalizedStatus},
        completed_at = CASE
          WHEN ${normalizedStatus} = 'completed' AND completed_at IS NULL THEN NOW()
          ELSE completed_at
        END
      WHERE order_id::text = ${String(orderId)}
        AND (${normalizedStatus} <> 'completed' OR status <> 'completed')
      RETURNING referrer_user_id::text AS referrer_user_id, status
    `;

    if (tracking?.referrer_user_id && normalizedStatus === 'completed') {
      const [updated] = await sql`
        UPDATE user_referrals
        SET total_referrals = COALESCE(total_referrals, 0) + 1
        WHERE user_id::text = ${tracking.referrer_user_id}
        RETURNING total_referrals, eligible_reward, reward_approved
      `;

      if (updated) {
        const total = Number(updated.total_referrals || 0);
        const hitTier = REWARD_THRESHOLDS.some((t) => total >= t);
        if (hitTier && !updated.eligible_reward && !updated.reward_approved) {
          await sql`
            UPDATE user_referrals
            SET eligible_reward = true
            WHERE user_id::text = ${tracking.referrer_user_id}
          `;
        }
      }
    }

    return NextResponse.json({ success: true, updated: Boolean(tracking) });
  } catch (err: any) {
    console.error('Failed to update referral status:', err);
    return NextResponse.json({ error: err.message || 'Failed to update referral' }, { status: 500 });
  }
}
