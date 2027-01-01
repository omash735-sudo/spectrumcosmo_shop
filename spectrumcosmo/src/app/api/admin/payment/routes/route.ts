// app/api/admin/payment/routes/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getDb, queryAsArray } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const searchParams = req.nextUrl.searchParams;
    const providerIdParam = searchParams.get('providerId');
    const providerId = providerIdParam ? parseInt(providerIdParam, 10) : null;

    if (providerIdParam && (providerId === null || Number.isNaN(providerId))) {
      return NextResponse.json({ error: 'Invalid providerId' }, { status: 400 });
    }

    const sql = getDb();

    const routes =
      providerId !== null
        ? await queryAsArray<any>`
            SELECT
              pr.*,
              p.name as provider_name,
              p.type as provider_type,
              p.category as provider_category
            FROM payment_routes pr
            JOIN payment_providers p ON p.id = pr.provider_id
            WHERE pr.provider_id = ${providerId}
            ORDER BY p.name ASC, pr.sending_country ASC, pr.sending_currency ASC
          `
        : await queryAsArray<any>`
            SELECT
              pr.*,
              p.name as provider_name,
              p.type as provider_type,
              p.category as provider_category
            FROM payment_routes pr
            JOIN payment_providers p ON p.id = pr.provider_id
            ORDER BY p.name ASC, pr.sending_country ASC, pr.sending_currency ASC
          `;

    return NextResponse.json({ routes });
  } catch (error) {
    console.error('Admin routes error:', error);
    return NextResponse.json({ error: 'Failed to get routes' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const {
      provider_id,
      sending_country,
      sending_currency,
      receiving_country,
      receiving_currency,
      min_amount,
      max_amount,
      fee_percentage,
      fee_fixed,
      is_active,
      requires_quote,
      verification_status,
      provider_config,
      display_order,
    } = body;

    if (!provider_id || !sending_country || !sending_currency) {
      return NextResponse.json(
        { error: 'Missing required fields: provider_id, sending_country, sending_currency' },
        { status: 400 }
      );
    }

    const sql = getDb();
    const rows = await queryAsArray<{ id: number }>`
      INSERT INTO payment_routes (
        provider_id,
        sending_country,
        sending_currency,
        receiving_country,
        receiving_currency,
        min_amount,
        max_amount,
        fee_percentage,
        fee_fixed,
        is_active,
        requires_quote,
        verification_status,
        provider_config,
        display_order
      ) VALUES (
        ${provider_id},
        ${sending_country},
        ${sending_currency},
        ${receiving_country || 'MW'},
        ${receiving_currency || 'MWK'},
        ${min_amount ?? 0},
        ${max_amount ?? null},
        ${fee_percentage ?? 0},
        ${fee_fixed ?? 0},
        ${is_active !== undefined ? is_active : true},
        ${requires_quote ?? false},
        ${verification_status || 'unverified'},
        ${JSON.stringify(provider_config || {})}::jsonb,
        ${display_order ?? 10}
      )
      RETURNING id
    `;

    const id = rows[0]?.id;

    return NextResponse.json({
      success: true,
      id,
      message: 'Payment route created successfully',
    });
  } catch (error) {
    console.error('Create route error:', error);
    return NextResponse.json({ error: 'Failed to create route' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { routeId, ...updates } = body;

    if (!routeId) {
      return NextResponse.json({ error: 'Route ID is required' }, { status: 400 });
    }

    const sql = getDb();
    const rows = await queryAsArray<{ id: number }>`
      UPDATE payment_routes
      SET
        sending_country = COALESCE(${updates.sending_country ?? null}, sending_country),
        sending_currency = COALESCE(${updates.sending_currency ?? null}, sending_currency),
        receiving_country = COALESCE(${updates.receiving_country ?? null}, receiving_country),
        receiving_currency = COALESCE(${updates.receiving_currency ?? null}, receiving_currency),
        min_amount = COALESCE(${updates.min_amount ?? null}, min_amount),
        max_amount = COALESCE(${updates.max_amount ?? null}, max_amount),
        fee_percentage = COALESCE(${updates.fee_percentage ?? null}, fee_percentage),
        fee_fixed = COALESCE(${updates.fee_fixed ?? null}, fee_fixed),
        is_active = COALESCE(${updates.is_active ?? null}, is_active),
        requires_quote = COALESCE(${updates.requires_quote ?? null}, requires_quote),
        verification_status = COALESCE(${updates.verification_status ?? null}, verification_status),
        provider_config = COALESCE(${updates.provider_config ? JSON.stringify(updates.provider_config) : null}::jsonb, provider_config),
        display_order = COALESCE(${updates.display_order ?? null}, display_order),
        updated_at = NOW()
      WHERE id = ${Number(routeId)}
      RETURNING id
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Route not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Route updated successfully',
    });
  } catch (error) {
    console.error('Update route error:', error);
    return NextResponse.json({ error: 'Failed to update route' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const searchParams = req.nextUrl.searchParams;
    const routeIdParam = searchParams.get('routeId');

    if (!routeIdParam) {
      return NextResponse.json({ error: 'Route ID is required' }, { status: 400 });
    }

    const routeId = parseInt(routeIdParam, 10);
    if (Number.isNaN(routeId)) {
      return NextResponse.json({ error: 'Invalid Route ID' }, { status: 400 });
    }

    const sql = getDb();
    const rows = await queryAsArray<{ id: number }>`
      DELETE FROM payment_routes
      WHERE id = ${routeId}
      RETURNING id
    `;

    if (rows.length === 0) {
      return NextResponse.json({ error: 'Route not found' }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      message: 'Route deleted successfully',
    });
  } catch (error) {
    console.error('Delete route error:', error);
    return NextResponse.json({ error: 'Failed to delete route' }, { status: 500 });
  }
}
