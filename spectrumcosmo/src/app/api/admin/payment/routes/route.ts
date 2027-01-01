// src/app/api/admin/payments/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb, queryAsArray } from '@/lib/db';

export const dynamic = 'force-dynamic';

// ============================================
// TYPES
// ============================================

interface PaymentRecord {
  id: string;
  order_id: string;
  amount: number | string;
  currency: string;
  status: string;
  provider: string | null;
  reference: string | null;
  created_at: Date;
  updated_at: Date;
}

interface SanitizedPayment extends Omit<PaymentRecord, 'amount'> {
  amount: number;
}

interface CreatePaymentBody {
  order_id: string;
  amount: number | string;
  currency?: string;
  status?: string;
  provider?: string | null;
  reference?: string | null;
}

interface UpdatePaymentBody {
  id: string;
  status?: string;
  reference?: string | null;
}

// ============================================
// HELPERS
// ============================================

function parseAmount(value: number | string | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^0-9.-]/g, '');
    const parsed = parseFloat(cleaned);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function handleError(context: string, err: unknown): NextResponse {
  console.error(`${context} error:`, err);
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
}

// ============================================
// GET – list payments (optionally filtered by status or orderId)
// ============================================
export async function GET(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const searchParams = req.nextUrl.searchParams;
    const status = searchParams.get('status');
    const orderId = searchParams.get('orderId');
    const sql = getDb();

    let rows: PaymentRecord[];
    if (status && orderId) {
      rows = await queryAsArray<PaymentRecord>`
        SELECT * FROM payments
        WHERE status = ${status} AND order_id = ${orderId}::uuid
        ORDER BY created_at DESC
      `;
    } else if (status) {
      rows = await queryAsArray<PaymentRecord>`
        SELECT * FROM payments
        WHERE status = ${status}
        ORDER BY created_at DESC
      `;
    } else if (orderId) {
      rows = await queryAsArray<PaymentRecord>`
        SELECT * FROM payments
        WHERE order_id = ${orderId}::uuid
        ORDER BY created_at DESC
      `;
    } else {
      rows = await queryAsArray<PaymentRecord>`
        SELECT * FROM payments
        ORDER BY created_at DESC
      `;
    }

    const payments: SanitizedPayment[] = rows.map((row) => ({
      ...row,
      amount: parseAmount(row.amount),
    }));

    return NextResponse.json({ payments });
  } catch (err) {
    return handleError('GET /api/admin/payments', err);
  }
}

// ============================================
// POST – create a payment record
// ============================================
export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body: CreatePaymentBody = await req.json();
    const {
      order_id,
      amount,
      currency = 'MWK',
      status = 'pending',
      provider = null,
      reference = null,
    } = body;

    if (!order_id || amount === undefined || amount === null) {
      return NextResponse.json(
        { error: 'order_id and amount are required' },
        { status: 400 }
      );
    }

    const numericAmount = parseAmount(amount);
    const sql = getDb();

    const rows = await queryAsArray<PaymentRecord>`
      INSERT INTO payments (
        order_id,
        amount,
        currency,
        status,
        provider,
        reference,
        created_at,
        updated_at
      ) VALUES (
        ${order_id}::uuid,
        ${numericAmount},
        ${currency},
        ${status},
        ${provider},
        ${reference},
        NOW(),
        NOW()
      )
      RETURNING *
    `;

    const created = rows[0];
    if (!created) {
      return NextResponse.json({ error: 'Failed to create payment' }, { status: 500 });
    }

    return NextResponse.json(
      {
        payment: {
          ...created,
          amount: parseAmount(created.amount),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleError('POST /api/admin/payments', err);
  }
}

// ============================================
// PATCH – update payment status or reference
// ============================================
export async function PATCH(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body: UpdatePaymentBody = await req.json();
    const { id, status, reference } = body;

    if (!id) {
      return NextResponse.json({ error: 'Payment id is required' }, { status: 400 });
    }

    const sql = getDb();
    const rows = await queryAsArray<PaymentRecord>`
      UPDATE payments
      SET
        status = COALESCE(${status ?? null}, status),
        reference = COALESCE(${reference ?? null}, reference),
        updated_at = NOW()
      WHERE id = ${id}::uuid
      RETURNING *
    `;

    const updated = rows[0];
    if (!updated) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
    }

    return NextResponse.json({
      payment: {
        ...updated,
        amount: parseAmount(updated.amount),
      },
    });
  } catch (err) {
    return handleError('PATCH /api/admin/payments', err);
  }
}

// ============================================
// DELETE – delete a payment record by id
// ============================================
export async function DELETE(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const id = req.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Payment id is required' }, { status: 400 });
    }

    const sql = getDb();
    const rows = await queryAsArray<{ id: string }>`
      DELETE FROM payments
      WHERE id = ${id}::uuid
      RETURNING id
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Payment not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleError('DELETE /api/admin/payments', err);
  }
}
