import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getVerifiedUser } from '@/lib/auth';

// GET - Fetch all addresses for the user
export async function GET(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req);
  if (error || !user?.id) {
    return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = String(user.id);

  try {
    const sql = getDb();
    const addresses = await sql`
      SELECT 
        id, 
        full_name, 
        phone_number, 
        address_line1, 
        address_line2,
        city, 
        state, 
        postal_code, 
        country, 
        is_default,
        created_at,
        updated_at
      FROM addresses
      WHERE user_id = ${userId}::uuid
      ORDER BY is_default DESC, created_at DESC
    `;

    return NextResponse.json(addresses);
  } catch (err) {
    console.error('Failed to fetch addresses:', err);
    return NextResponse.json([]);
  }
}

// POST - Create a new address
export async function POST(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req);
  if (error || !user?.id) {
    return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = String(user.id);

  try {
    const {
      full_name,
      phone_number,
      email,
      address_line1,
      address_line2,
      city,
      state,
      postal_code,
      country,
      is_default,
    } = await req.json();

    // Validation
    const errors: string[] = [];
    if (!full_name?.trim()) errors.push('Full name is required');
    if (!phone_number?.trim()) errors.push('Phone number is required');
    if (!address_line1?.trim()) errors.push('Address line 1 is required');
    if (!city?.trim()) errors.push('City is required');

    if (errors.length > 0) {
      return NextResponse.json({ error: errors.join(', ') }, { status: 400 });
    }

    const sql = getDb();

    // If this address is set as default, remove default from other addresses
    if (is_default) {
      await sql`
        UPDATE addresses SET is_default = FALSE
        WHERE user_id = ${userId}::uuid
      `;
    }

    const [address] = await sql`
      INSERT INTO addresses (
        user_id, 
        full_name, 
        phone_number, 
        email,
        address_line1, 
        address_line2,
        city, 
        state, 
        postal_code, 
        country, 
        is_default, 
        created_at, 
        updated_at
      ) VALUES (
        ${userId}::uuid, 
        ${full_name.trim()}, 
        ${phone_number.trim()}, 
        ${email?.trim() || null},
        ${address_line1.trim()}, 
        ${address_line2?.trim() || null},
        ${city.trim()}, 
        ${state?.trim() || null}, 
        ${postal_code?.trim() || null}, 
        ${country?.trim() || 'Malawi'},
        ${is_default || false}, 
        NOW(), 
        NOW()
      )
      RETURNING *
    `;

    return NextResponse.json(address, { status: 201 });
  } catch (err) {
    console.error('Failed to create address:', err);
    return NextResponse.json(
      { error: 'Failed to create address' },
      { status: 500 }
    );
  }
}

// PUT - Update an existing address
export async function PUT(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req);
  if (error || !user?.id) {
    return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = String(user.id);

  try {
    const {
      id,
      full_name,
      phone_number,
      email,
      address_line1,
      address_line2,
      city,
      state,
      postal_code,
      country,
      is_default,
    } = await req.json();

    if (!id) {
      return NextResponse.json(
        { error: 'Address ID required' },
        { status: 400 }
      );
    }
    const addressId = String(id);

    const sql = getDb();

    // Check if address belongs to user
    const [existing] = await sql`
      SELECT id FROM addresses
      WHERE id = ${addressId}::uuid AND user_id = ${userId}::uuid
    `;

    if (!existing) {
      return NextResponse.json(
        { error: 'Address not found' },
        { status: 404 }
      );
    }

    // If this address is set as default, remove default from other addresses
    if (is_default) {
      await sql`
        UPDATE addresses SET is_default = FALSE
        WHERE user_id = ${userId}::uuid AND id != ${addressId}::uuid
      `;
    }

    const [address] = await sql`
      UPDATE addresses SET
        full_name = ${full_name?.trim()},
        phone_number = ${phone_number?.trim()},
        email = ${email?.trim() || null},
        address_line1 = ${address_line1?.trim()},
        address_line2 = ${address_line2?.trim() || null},
        city = ${city?.trim()},
        state = ${state?.trim() || null},
        postal_code = ${postal_code?.trim() || null},
        country = ${country?.trim() || 'Malawi'},
        is_default = ${is_default || false},
        updated_at = NOW()
      WHERE id = ${addressId}::uuid AND user_id = ${userId}::uuid
      RETURNING *
    `;

    return NextResponse.json(address);
  } catch (err) {
    console.error('Failed to update address:', err);
    return NextResponse.json(
      { error: 'Failed to update address' },
      { status: 500 }
    );
  }
}

// DELETE - Remove an address
export async function DELETE(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req);
  if (error || !user?.id) {
    return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = String(user.id);

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'Address ID required' },
        { status: 400 }
      );
    }
    const addressId = String(id);

    const sql = getDb();

    // Check if this is the only address before deleting
    const [addressCount] = await sql`
      SELECT COUNT(*) as count
      FROM addresses 
      WHERE user_id = ${userId}::uuid
    `;

    const isOnlyAddress = parseInt(String(addressCount?.count ?? '0'), 10) === 1;

    const [deleted] = await sql`
      DELETE FROM addresses
      WHERE id = ${addressId}::uuid AND user_id = ${userId}::uuid
      RETURNING id, is_default
    `;

    if (!deleted) {
      return NextResponse.json(
        { error: 'Address not found' },
        { status: 404 }
      );
    }

    // If we deleted the default address and there are other addresses, make another one default
    if (deleted.is_default && !isOnlyAddress) {
      await sql`
        UPDATE addresses 
        SET is_default = TRUE 
        WHERE id = (
          SELECT id FROM addresses
          WHERE user_id = ${userId}::uuid
          ORDER BY created_at ASC
          LIMIT 1
        )
      `;
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Failed to delete address:', err);
    return NextResponse.json(
      { error: 'Failed to delete address' },
      { status: 500 }
    );
  }
}
