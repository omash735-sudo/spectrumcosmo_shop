import { NextRequest, NextResponse } from 'next/server';
import { getDb, queryOne, queryAsArray } from '@/lib/db';
import { getVerifiedUser } from '@/lib/auth';
import { sendMail } from '@/lib/mailer';

export const dynamic = 'force-dynamic';

interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  profileImage: string | null;
}

interface Product {
  name: string;
  price: number;
  image: string | null;
  currency: string;
}

interface UpdateProfileBody {
  name?: string;
  phone?: string;
  newsletterSubscribed?: boolean;
  profileImage?: string;
}

async function getRecentProducts(limit: number = 4): Promise<Product[]> {
  try {
    return await queryAsArray<Product>`
      SELECT name, price, image, currency
      FROM products
      ORDER BY created_at DESC
      LIMIT ${limit}
    `;
  } catch (err) {
    console.error('Failed to fetch products for email:', err);
    return [];
  }
}

function generateProductCards(products: Product[]): string {
  if (products.length === 0) {
    return '<p>Check out our new arrivals on our website!</p>';
  }
  return products.map((product) => `
    <div style="flex: 1; min-width: 120px; text-align: center; background: #f9f9f9; padding: 12px; border-radius: 12px; margin: 4px;">
      <img src="${product.image || 'https://res.cloudinary.com/dfsvnaslv/image/upload/v1777984813/1002913280-removebg-preview_cwcz7u.png'}" 
           style="width:80px; border-radius:8px;" 
           alt="${product.name}" />
      <p style="font-size:12px; margin-top:6px;"><strong>${product.name}</strong></p>
      <p style="color:#F97316; font-size:12px;">${product.currency || 'MWK'} ${product.price.toLocaleString()}</p>
    </div>
  `).join('');
}

async function sendWelcomeBackEmail(email: string, name: string | null, products: Product[]): Promise<void> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://spectrumcosmo.com';
  const productsHtml = generateProductCards(products);
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: auto; border: 1px solid #e0e0e0; border-radius: 20px; overflow: hidden;">
      <div style="background: #F97316; padding: 20px; text-align: center;">
        <h2 style="color: white; margin: 0;">You're back!</h2>
      </div>
      <div style="padding: 24px; background: white;">
        <p style="font-size: 16px;">Hi <strong>${name || 'there'}</strong>,</p>
        <p>Great to have you subscribed again. Here are some of the latest items we've dropped:</p>
        <div style="display: flex; flex-wrap: wrap; gap: 12px; margin: 20px 0;">
          ${productsHtml}
        </div>
        <div style="text-align: center; margin: 30px 0 20px;">
          <a href="${appUrl}/products" 
             style="background: #F97316; color: white; padding: 10px 24px; border-radius: 40px; text-decoration: none; font-weight: bold;">
            Shop new arrivals
          </a>
        </div>
        <p style="font-size: 12px; color: #888;">We'll only send you updates on products and offers. Unsubscribe anytime.</p>
        <hr style="margin: 20px 0;" />
        <p style="font-size: 12px;">SpectrumCosmo – Wear your excitement with pride.</p>
      </div>
    </div>
  `;
  await sendMail({
    to: email,
    subject: "We missed you! Here's what's new at SpectrumCosmo",
    text: `Hi ${name || 'there'}, welcome back to our newsletter. Check out our latest products at ${appUrl}/products`,
    html,
  });
}

async function sendUnsubscribeEmail(email: string): Promise<void> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://spectrumcosmo.com';
  await sendMail({
    to: email,
    subject: "You've unsubscribed from SpectrumCosmo newsletters",
    text: `We're sorry to see you go. If this was a mistake, you can resubscribe anytime from your account settings at ${appUrl}/account/settings.`,
  });
}

export async function PATCH(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req);
  if (error || !user?.id) {
    return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = String(user.id);

  try {
    const body = (await req.json()) as UpdateProfileBody;
    const { name, phone, newsletterSubscribed, profileImage } = body;

    const sql = getDb() as any;

    const updates: string[] = [];
    const params: unknown[] = [];

    if (name !== undefined) {
      updates.push(`name = $${params.length + 1}`);
      params.push(name);
    }
    if (phone !== undefined) {
      updates.push(`phone = $${params.length + 1}`);
      params.push(phone);
    }
    if (profileImage !== undefined) {
      updates.push(`profile_image = $${params.length + 1}`);
      params.push(profileImage);
    }

    let updated: UserProfile | null = null;

    if (updates.length > 0) {
      updates.push('updated_at = NOW()');
      params.push(userId);
      const query = `
        UPDATE users
        SET ${updates.join(', ')}
        WHERE id = $${params.length}::uuid
        RETURNING id, name, email, phone, profile_image AS "profileImage"
      `;
      const result = typeof sql.query === 'function'
        ? await sql.query(query, params)
        : await sql(query, params);
      const rows = Array.isArray(result) ? result : result?.rows || [];
      updated = (rows[0] as UserProfile) || null;
    } else {
      updated = await queryOne<UserProfile>`
        SELECT id, name, email, phone, profile_image AS "profileImage"
        FROM users
        WHERE id = ${userId}::uuid
      `;
    }

    if (!updated) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (newsletterSubscribed !== undefined) {
      const normalizedEmail = updated.email.toLowerCase();
      const currentSub = await queryOne<{ is_subscribed: boolean }>`
        SELECT is_subscribed FROM newsletter_subscriptions
        WHERE email = ${normalizedEmail}
      `;
      const wasSubscribed = currentSub?.is_subscribed === true;

      await sql`
        INSERT INTO newsletter_subscriptions (email, user_id, is_subscribed, subscribed_at)
        VALUES (${normalizedEmail}, ${userId}::uuid, ${newsletterSubscribed}, NOW())
        ON CONFLICT (email) DO UPDATE SET
          user_id = EXCLUDED.user_id,
          is_subscribed = EXCLUDED.is_subscribed,
          updated_at = NOW()
      `;

      if (newsletterSubscribed === true && !wasSubscribed) {
        const recentProducts = await getRecentProducts(4);
        sendWelcomeBackEmail(updated.email, updated.name, recentProducts).catch((err) => {
          console.error('Welcome back email failed:', err);
        });
      } else if (newsletterSubscribed === false && wasSubscribed) {
        sendUnsubscribeEmail(updated.email).catch((err) => {
          console.error('Unsubscribe email failed:', err);
        });
      }
    }

    return NextResponse.json({ user: updated });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Internal server error';
    console.error('Profile update error:', errorMessage);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req);
  if (error || !user?.id) {
    return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = String(user.id);

  try {
    const userData = await queryOne<UserProfile>`
      SELECT id, name, email, phone, profile_image AS "profileImage"
      FROM users
      WHERE id = ${userId}::uuid
    `;
    if (!userData) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    return NextResponse.json({ user: userData });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Internal server error';
    console.error('Error fetching user:', errorMessage);
    return NextResponse.json({ error: 'Failed to fetch user profile' }, { status: 500 });
  }
}
