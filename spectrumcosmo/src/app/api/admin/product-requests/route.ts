// app/api/admin/product-requests/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Types
interface ProductRequest {
  id: string;
  title: string;
  description: string;
  status: string;
  like_count: number;
  created_at: Date;
  user_id: string;
  category_name: string | null;
  admin_notes: string | null;
}

interface UserInfo {
  name: string;
  email: string;
}

interface CountResult {
  count: string | number;
}

interface AdminProductRequest {
  id: string;
  title: string;
  description: string;
  status: string;
  like_count: number;
  created_at: Date;
  user_name: string;
  user_email: string;
  image_count: number;
  category_name: string | null;
  images: Array<{ id: string; image_url: string; display_order: number }>;
  admin_notes: string | null;
}

interface PatchBody {
  id: string;
  status: string;
  admin_notes?: string;
}

// Helper function to safely parse count
function safeParseCount(count: string | number | undefined | null): number {
  if (typeof count === 'number') return count;
  if (typeof count === 'string') {
    const parsed = parseInt(count, 10);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

// All 6 statuses matching customer-facing pages
const validStatuses = ['pending', 'reviewing', 'approved', 'rejected', 'sourcing', 'available'];

export async function GET(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(req.url);
  const status = url.searchParams.get('status') || 'pending';

  // Validate status parameter
  const sanitizedStatus = validStatuses.includes(status) ? status : 'pending';

  const sql = getDb();

  try {
    // Query with category name and admin_notes
    const requests = await sql`
      SELECT 
        r.id,
        r.title,
        r.description,
        r.status,
        r.like_count,
        r.created_at,
        r.user_id,
        r.admin_notes,
        c.name as category_name
      FROM product_requests r
      LEFT JOIN categories c ON c.id = r.category_id
      WHERE r.status = ${sanitizedStatus}
      ORDER BY r.created_at DESC
    ` as ProductRequest[];

    // Return empty array if no results
    if (!requests || requests.length === 0) {
      return NextResponse.json([]);
    }

    // Get user info, images, and like count for each request
    const results: AdminProductRequest[] = [];
    for (const request of requests) {
      const [user] = await sql`
        SELECT name, email FROM users WHERE id = ${request.user_id}
      ` as UserInfo[];

      const [imageCount] = await sql`
        SELECT COUNT(*) as count FROM request_images WHERE request_id = ${request.id}
      ` as CountResult[];

      const [likeCount] = await sql`
        SELECT COUNT(*) as count FROM request_likes WHERE request_id = ${request.id}
      ` as CountResult[];

      // Get images with display_order
      const images = await sql`
        SELECT id, image_url, display_order
        FROM request_images
        WHERE request_id = ${request.id}
        ORDER BY display_order ASC
      ` as { id: string; image_url: string; display_order: number }[];

      results.push({
        id: request.id,
        title: request.title,
        description: request.description,
        status: request.status,
        like_count: safeParseCount(likeCount?.count),
        created_at: request.created_at,
        user_name: user?.name || 'Unknown',
        user_email: user?.email || '',
        image_count: safeParseCount(imageCount?.count),
        category_name: request.category_name || null,
        images: images || [],
        admin_notes: request.admin_notes || null,
      });
    }

    return NextResponse.json(results);
  } catch (err) {
    console.error('Admin requests GET error:', err);
    return NextResponse.json({ error: 'Failed to fetch product requests' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json() as PatchBody;
    const { id, status, admin_notes } = body;

    if (!id || !status) {
      return NextResponse.json({ error: 'id and status required' }, { status: 400 });
    }

    // Validate status
    if (!validStatuses.includes(status)) {
      return NextResponse.json({ error: 'Invalid status value' }, { status: 400 });
    }

    const sql = getDb();

    // Check if request exists
    const [existingRequest] = await sql`
      SELECT id FROM product_requests WHERE id = ${id}
    `;

    if (!existingRequest) {
      return NextResponse.json({ error: 'Product request not found' }, { status: 404 });
    }

    await sql`
      UPDATE product_requests 
      SET status = ${status}, admin_notes = ${admin_notes || null}, updated_at = NOW()
      WHERE id = ${id}
    `;

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Admin PATCH error:', err);
    return NextResponse.json({ error: 'Failed to update product request' }, { status: 500 });
  }
}
