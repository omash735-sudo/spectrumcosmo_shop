import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getAdminFromCookies } from '@/lib/auth';

export const dynamic = 'force-dynamic';

async function requireAdminSession() {
  const admin = await getAdminFromCookies();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export async function GET() {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const sql = getDb();
    const templates = await sql`
      SELECT
        et.*,
        os.name as status_name,
        tc.name as category_name
      FROM email_templates et
      LEFT JOIN order_statuses os ON os.id = et.status_id
      LEFT JOIN template_categories tc ON tc.id = et.category_id
      ORDER BY et.created_at DESC
    `;
    return NextResponse.json(templates);
  } catch (err) {
    console.error('GET email templates error:', err);
    return NextResponse.json({ error: 'Failed to fetch email templates' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const {
      name,
      slug,
      description,
      status_id,
      category_id,
      subject,
      html_content,
      text_content,
      placeholders,
      is_active,
      is_default,
    } = await req.json();

    if (!name || !subject || !html_content) {
      return NextResponse.json(
        { error: 'Name, subject, and HTML content are required' },
        { status: 400 }
      );
    }

    const sql = getDb();
    const [template] = await sql`
      INSERT INTO email_templates (
        name, slug, description, status_id, category_id, subject,
        html_content, text_content, placeholders, is_active, is_default
      ) VALUES (
        ${name},
        ${slug || null},
        ${description || null},
        ${status_id || null},
        ${category_id || null},
        ${subject},
        ${html_content},
        ${text_content || null},
        ${placeholders || '[]'},
        ${is_active ?? true},
        ${is_default ?? false}
      )
      RETURNING *
    `;

    return NextResponse.json(template, { status: 201 });
  } catch (err) {
    console.error('POST email template error:', err);
    return NextResponse.json({ error: 'Failed to create email template' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const {
      id,
      name,
      slug,
      description,
      status_id,
      category_id,
      subject,
      html_content,
      text_content,
      placeholders,
      is_active,
      is_default,
    } = await req.json();

    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    const sql = getDb();
    const [template] = await sql`
      UPDATE email_templates
      SET
        name = COALESCE(${name ?? null}, name),
        slug = COALESCE(${slug ?? null}, slug),
        description = COALESCE(${description ?? null}, description),
        status_id = COALESCE(${status_id ?? null}, status_id),
        category_id = COALESCE(${category_id ?? null}, category_id),
        subject = COALESCE(${subject ?? null}, subject),
        html_content = COALESCE(${html_content ?? null}, html_content),
        text_content = COALESCE(${text_content ?? null}, text_content),
        placeholders = COALESCE(${placeholders ?? null}, placeholders),
        is_active = COALESCE(${is_active ?? null}, is_active),
        is_default = COALESCE(${is_default ?? null}, is_default),
        updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;

    if (!template) {
      return NextResponse.json({ error: 'Email template not found' }, { status: 404 });
    }

    return NextResponse.json(template);
  } catch (err) {
    console.error('PATCH email template error:', err);
    return NextResponse.json({ error: 'Failed to update email template' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const id = new URL(req.url).searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'ID required' }, { status: 400 });
    }

    const sql = getDb();
    const [deleted] = await sql`
      DELETE FROM email_templates
      WHERE id = ${id}
      RETURNING id
    `;

    if (!deleted) {
      return NextResponse.json({ error: 'Email template not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE email template error:', err);
    return NextResponse.json({ error: 'Failed to delete email template' }, { status: 500 });
  }
}
