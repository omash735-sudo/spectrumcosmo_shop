// app/api/admin/products/[id]/variants/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb, queryOne, queryMany } from '@/lib/db';

export const dynamic = 'force-dynamic';

interface ProductVariant {
  id: string;
  product_id: string;
  size: string | null;
  color: string | null;
  price_override: number | null;
  compare_price_override: number | null;
  stock_quantity: number;
  sku: string | null;
  image_url: string | null;
  gallery_images: string[] | null;
  is_active: boolean;
  display_order: number;
  created_at: Date;
  updated_at: Date;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id: productId } = await params;
    const variants = await queryMany<ProductVariant>`
      SELECT * FROM product_variants 
      WHERE product_id = ${productId}
      ORDER BY display_order ASC
    `;
    return NextResponse.json(variants);
  } catch (err) {
    console.error('Failed to fetch product variants:', err);
    return NextResponse.json({ error: 'Failed to fetch product variants' }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id: productId } = await params;
    const body = await req.json();

    // Check if this is a bulk request
    if (body.bulk && body.variants && Array.isArray(body.variants)) {
      return handleBulkCreate(productId, body.variants);
    }

    // Single variant creation
    const {
      size,
      color,
      price_override,
      compare_price_override,
      stock_quantity,
      sku,
      image_url,
      gallery_images,
      display_order,
    } = body;

    const sql = getDb();

    const [maxOrder] = await sql`
      SELECT COALESCE(MAX(display_order), -1) + 1 as next_order
      FROM product_variants
      WHERE product_id = ${productId}
    `;

    const newVariant = await queryOne<ProductVariant>`
      INSERT INTO product_variants (
        product_id, 
        size, 
        color, 
        price_override, 
        compare_price_override, 
        stock_quantity, 
        sku, 
        image_url,
        gallery_images,
        display_order
      )
      VALUES (
        ${productId}, 
        ${size || null}, 
        ${color || null}, 
        ${price_override ?? null}, 
        ${compare_price_override ?? null}, 
        ${stock_quantity || 0}, 
        ${sku || null}, 
        ${image_url || null},
        ${gallery_images && gallery_images.length > 0 ? JSON.stringify(gallery_images) : null}::jsonb,
        ${display_order !== undefined ? display_order : maxOrder?.next_order || 0}
      )
      RETURNING *
    `;

    if (!newVariant) {
      return NextResponse.json({ error: 'Failed to create variant' }, { status: 500 });
    }
    return NextResponse.json(newVariant, { status: 201 });
  } catch (err) {
    console.error('Failed to create product variant:', err);
    return NextResponse.json({ error: 'Failed to create product variant' }, { status: 500 });
  }
}

async function handleBulkCreate(productId: string, variants: any[]) {
  const sql = getDb();
  const created: any[] = [];
  const errors: any[] = [];

  // Get current max display order
  const [maxOrder] = await sql`
    SELECT COALESCE(MAX(display_order), -1) + 1 as next_order
    FROM product_variants
    WHERE product_id = ${productId}
  `;
  let order = maxOrder?.next_order || 0;

  for (const variant of variants) {
    try {
      const {
        size,
        color,
        price_override,
        compare_price_override,
        stock_quantity,
        sku,
        image_url,
        gallery_images,
        is_active,
      } = variant;

      const newVariant = await queryOne<ProductVariant>`
        INSERT INTO product_variants (
          product_id, 
          size, 
          color, 
          price_override, 
          compare_price_override, 
          stock_quantity, 
          sku, 
          image_url,
          gallery_images,
          display_order,
          is_active
        )
        VALUES (
          ${productId}, 
          ${size || null}, 
          ${color || null}, 
          ${price_override ?? null}, 
          ${compare_price_override ?? null}, 
          ${stock_quantity || 0}, 
          ${sku || null}, 
          ${image_url || null},
          ${gallery_images && gallery_images.length > 0 ? JSON.stringify(gallery_images) : null}::jsonb,
          ${order},
          ${is_active !== undefined ? is_active : true}
        )
        RETURNING *
      `;

      if (newVariant) {
        created.push(newVariant);
        order++;
      } else {
        errors.push({ variant, error: 'Failed to create variant' });
      }
    } catch (err) {
      errors.push({
        variant,
        error: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  }

  return NextResponse.json(
    {
      success: true,
      created: created,
      errors: errors,
      total_created: created.length,
      total_errors: errors.length,
    },
    { status: 201 }
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id: productId } = await params;
    const {
      variantId,
      size,
      color,
      price_override,
      compare_price_override,
      stock_quantity,
      sku,
      image_url,
      gallery_images,
      is_active,
      display_order,
    } = await req.json();

    if (!variantId) {
      return NextResponse.json({ error: 'Variant ID required' }, { status: 400 });
    }

    const updated = await queryOne<ProductVariant>`
      UPDATE product_variants SET
        size = COALESCE(${size ?? null}, size),
        color = COALESCE(${color ?? null}, color),
        price_override = COALESCE(${price_override ?? null}, price_override),
        compare_price_override = COALESCE(${compare_price_override ?? null}, compare_price_override),
        stock_quantity = COALESCE(${stock_quantity ?? null}, stock_quantity),
        sku = COALESCE(${sku ?? null}, sku),
        image_url = COALESCE(${image_url ?? null}, image_url),
        gallery_images = COALESCE(${gallery_images && gallery_images.length > 0 ? JSON.stringify(gallery_images) : null}::jsonb, gallery_images),
        is_active = COALESCE(${is_active ?? null}, is_active),
        display_order = COALESCE(${display_order ?? null}, display_order),
        updated_at = NOW()
      WHERE id = ${variantId} AND product_id = ${productId}
      RETURNING *
    `;

    if (!updated) {
      return NextResponse.json({ error: 'Variant not found' }, { status: 404 });
    }
    return NextResponse.json(updated);
  } catch (err) {
    console.error('Failed to update product variant:', err);
    return NextResponse.json({ error: 'Failed to update product variant' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id: productId } = await params;
    const url = new URL(req.url);
    const variantId = url.searchParams.get('variantId');

    if (!variantId) {
      return NextResponse.json({ error: 'Variant ID required' }, { status: 400 });
    }

    const result = await queryMany<{ id: string }>`
      DELETE FROM product_variants
      WHERE id = ${variantId} AND product_id = ${productId}
      RETURNING id
    `;

    if (result.length === 0) {
      return NextResponse.json({ error: 'Variant not found' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Failed to delete product variant:', err);
    return NextResponse.json({ error: 'Failed to delete product variant' }, { status: 500 });
  }
}
