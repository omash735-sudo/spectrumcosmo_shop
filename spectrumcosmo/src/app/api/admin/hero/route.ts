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
    const data = await sql`SELECT * FROM hero_sections ORDER BY page`;
    return NextResponse.json(data);
  } catch (err) {
    console.error('GET /api/admin/hero error:', err);
    return NextResponse.json({ error: 'Failed to fetch hero sections' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const authError = await requireAdminSession();
  if (authError) return authError;

  try {
    const body = await req.json();
    const {
      page,
      // existing fields (keep as is)
      type,
      images,
      title,
      subtitle,
      text_color,
      text_size,
      text_alignment,
      vertical_position,
      button_label,
      button_link,
      button_placement,
      overlay_opacity,
      active,
      // new home page fields
      badge_text,
      badge_link,
      heading_prefix,
      highlighted_word,
      description,
      button1_text,
      button1_link,
      button2_text,
      button2_link,
      feature1,
      feature2,
      feature3,
      cat_image1_url,
      cat_image1_alt,
      cat_image2_url,
      cat_image2_alt,
      cat_image3_url,
      cat_image3_alt,
      cat_image4_url,
      cat_image4_alt,
    } = body;

    if (!page || typeof page !== 'string' || !page.trim()) {
      return NextResponse.json({ error: 'Page is required' }, { status: 400 });
    }

    const sql = getDb();
    await sql`
      INSERT INTO hero_sections (
        page, type, images, title, subtitle, text_color, text_size,
        text_alignment, vertical_position, button_label, button_link,
        button_placement, overlay_opacity, active,
        badge_text, badge_link, heading_prefix, highlighted_word,
        description, button1_text, button1_link, button2_text, button2_link,
        feature1, feature2, feature3,
        cat_image1_url, cat_image1_alt,
        cat_image2_url, cat_image2_alt,
        cat_image3_url, cat_image3_alt,
        cat_image4_url, cat_image4_alt,
        updated_at
      )
      VALUES (
        ${page.trim()},
        ${type ?? null},
        ${images ?? null},
        ${title ?? null},
        ${subtitle ?? null},
        ${text_color ?? null},
        ${text_size ?? null},
        ${text_alignment ?? null},
        ${vertical_position ?? null},
        ${button_label ?? null},
        ${button_link ?? null},
        ${button_placement ?? null},
        ${overlay_opacity ?? null},
        ${active ?? true},
        ${badge_text ?? null},
        ${badge_link ?? null},
        ${heading_prefix ?? null},
        ${highlighted_word ?? null},
        ${description ?? null},
        ${button1_text ?? null},
        ${button1_link ?? null},
        ${button2_text ?? null},
        ${button2_link ?? null},
        ${feature1 ?? null},
        ${feature2 ?? null},
        ${feature3 ?? null},
        ${cat_image1_url ?? null},
        ${cat_image1_alt ?? null},
        ${cat_image2_url ?? null},
        ${cat_image2_alt ?? null},
        ${cat_image3_url ?? null},
        ${cat_image3_alt ?? null},
        ${cat_image4_url ?? null},
        ${cat_image4_alt ?? null},
        NOW()
      )
      ON CONFLICT (page) DO UPDATE SET
        type = EXCLUDED.type,
        images = EXCLUDED.images,
        title = EXCLUDED.title,
        subtitle = EXCLUDED.subtitle,
        text_color = EXCLUDED.text_color,
        text_size = EXCLUDED.text_size,
        text_alignment = EXCLUDED.text_alignment,
        vertical_position = EXCLUDED.vertical_position,
        button_label = EXCLUDED.button_label,
        button_link = EXCLUDED.button_link,
        button_placement = EXCLUDED.button_placement,
        overlay_opacity = EXCLUDED.overlay_opacity,
        active = EXCLUDED.active,
        badge_text = EXCLUDED.badge_text,
        badge_link = EXCLUDED.badge_link,
        heading_prefix = EXCLUDED.heading_prefix,
        highlighted_word = EXCLUDED.highlighted_word,
        description = EXCLUDED.description,
        button1_text = EXCLUDED.button1_text,
        button1_link = EXCLUDED.button1_link,
        button2_text = EXCLUDED.button2_text,
        button2_link = EXCLUDED.button2_link,
        feature1 = EXCLUDED.feature1,
        feature2 = EXCLUDED.feature2,
        feature3 = EXCLUDED.feature3,
        cat_image1_url = EXCLUDED.cat_image1_url,
        cat_image1_alt = EXCLUDED.cat_image1_alt,
        cat_image2_url = EXCLUDED.cat_image2_url,
        cat_image2_alt = EXCLUDED.cat_image2_alt,
        cat_image3_url = EXCLUDED.cat_image3_url,
        cat_image3_alt = EXCLUDED.cat_image3_alt,
        cat_image4_url = EXCLUDED.cat_image4_url,
        cat_image4_alt = EXCLUDED.cat_image4_alt,
        updated_at = NOW()
    `;
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('PUT /api/admin/hero error:', err);
    return NextResponse.json({ error: 'Failed to update hero section' }, { status: 500 });
  }
}
