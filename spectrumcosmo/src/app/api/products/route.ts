import { NextRequest, NextResponse } from 'next/server';
import { getAdminFromCookies } from '@/lib/auth';
import { getDb, queryOne, queryAsArray } from '@/lib/db';

export const dynamic = 'force-dynamic';

interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  image_url: string | null;
  category_id: string | null;
  status: string;
  stock_quantity: number;
  is_featured: boolean;
  created_at: Date;
  category_name?: string;
  avg_rating?: number;
  review_count?: number;
}

async function requireAdminSession() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export async function GET() {
  try {
    const products = await queryAsArray<Product>`
      SELECT
        p.*,
        c.name AS category_name,
        COALESCE(r.avg_rating, 0)::float AS avg_rating,
        COALESCE(r.review_count, 0)::int AS review_count
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN (
        SELECT
          product_id,
          ROUND(AVG(rating)::numeric, 2) AS avg_rating,
          COUNT(*)::int AS review_count
        FROM reviews
        WHERE status = 'approved'
        GROUP BY product_id
      ) r ON r.product_id = p.id
      ORDER BY p.created_at DESC
    `;

    return NextResponse.json(products, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
      },
    });
  } catch (err) {
    console.error('GET /api/products error:', err);
    return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const {
      name,
      description,
      price_mwk,
      image_url,
      category_id,
      status,
      stock_quantity,
      is_featured,
    } = await req.json();

    if (!name || price_mwk === undefined || Number.isNaN(Number(price_mwk)) || !category_id) {
      return NextResponse.json(
        { error: 'Name, valid price and category required' },
        { status: 400 }
      );
    }

    const sql = getDb();
    const newProduct = await queryOne<Product>`
      INSERT INTO products (
        name, description, price, currency, image_url, category_id, status, stock_quantity, is_featured
      )
      VALUES (
        ${name},
        ${description || ''},
        ${Number(price_mwk)},
        'MWK',
        ${image_url || ''},
        ${category_id},
        ${status || 'in_stock'},
        ${Number(stock_quantity ?? 0)},
        ${Boolean(is_featured)}
      )
      RETURNING *
    `;

    if (!newProduct) {
      return NextResponse.json({ error: 'Failed to create product' }, { status: 500 });
    }

    return NextResponse.json(newProduct, { status: 201 });
  } catch (err) {
    console.error('POST /api/products error:', err);
    return NextResponse.json({ error: 'Failed to create product' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const {
      id,
      name,
      description,
      price_mwk,
      image_url,
      category_id,
      status,
      stock_quantity,
      is_featured,
    } = await req.json();

    if (!id) {
      return NextResponse.json({ error: 'ID required' }, { status: 400 });
    }

    const updatedProduct = await queryOne<Product>`
      UPDATE products SET
        name = COALESCE(${name ?? null}, name),
        description = COALESCE(${description ?? null}, description),
        price = COALESCE(${price_mwk ?? null}, price),
        currency = 'MWK',
        image_url = COALESCE(${image_url ?? null}, image_url),
        category_id = COALESCE(${category_id ?? null}, category_id),
        status = COALESCE(${status ?? null}, status),
        stock_quantity = COALESCE(${stock_quantity ?? null}, stock_quantity),
        is_featured = COALESCE(${is_featured ?? null}, is_featured),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    if (!updatedProduct) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    return NextResponse.json(updatedProduct);
  } catch (err) {
    console.error('PATCH /api/products error:', err);
    return NextResponse.json({ error: 'Failed to update product' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const url = new URL(req.url);
    const id = url.searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID required' }, { status: 400 });
    }

    const sql = getDb();
    const [deleted] = await sql`
      DELETE FROM products
      WHERE id = ${id}
      RETURNING id
    `;

    if (!deleted) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/products error:', err);
    return NextResponse.json({ error: 'Failed to delete product' }, { status: 500 });
  }
}
