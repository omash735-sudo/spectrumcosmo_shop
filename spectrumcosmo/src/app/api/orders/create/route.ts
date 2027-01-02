import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb, queryOne, queryAsArray } from '@/lib/db';
import { sendMail } from '@/lib/mailer';
import { getVerifiedUser } from '@/lib/auth';

const SUPPORT_EMAIL = 'spectrumcosmo01@gmail.com';

interface OrderItemInput {
  product_id?: string;
  productId?: string;
  variant_id?: string | null;
  variantId?: string | null;
  product_name?: string;
  name?: string;
  quantity: number;
  custom_details?: string | null;
}

function renderEmailTemplate(template: string, placeholders: Record<string, string>): string {
  let result = template;
  for (const [key, value] of Object.entries(placeholders)) {
    result = result.replace(new RegExp(`{{${key}}}`, 'g'), value);
  }
  return result;
}

async function getEmailTemplate(name: string) {
  const templates = await queryAsArray<{ html_template: string; subject: string }>`
    SELECT html_template, subject
    FROM email_templates
    WHERE name = ${name} AND is_active = true
    LIMIT 1
  `;
  return templates[0] || null;
}

export async function POST(req: NextRequest) {
  const requestId = crypto.randomUUID().slice(0, 8);
  let step = 'init';

  try {
    step = 'auth';
    let userId: string | null = null;
    try {
      const auth = await getVerifiedUser(req);
      if (!auth?.error && auth?.user?.id) {
        userId = String(auth.user.id);
      }
    } catch {
      userId = null;
    }

    step = 'parse_body';
    const body = await req.json();
    const {
      customer_name,
      customer_email,
      phone_number,
      location,
      delivery_address,
      notes,
      items,
      custom_delivery_method,
      delivery_method_id,
      payment_provider_id,
      payment_method,
      promo_code,
      referral_code,
      currency = 'MWK',
    } = body;

    const resolvedLocation = String(location || delivery_address || '').trim();
    const missingFields: string[] = [];
    if (!customer_name) missingFields.push('Full name');
    if (!customer_email) missingFields.push('Email address');
    if (!phone_number) missingFields.push('Phone number');
    if (!resolvedLocation) missingFields.push('Delivery location');
    if (!Array.isArray(items) || items.length === 0) missingFields.push('Items');

    if (missingFields.length > 0) {
      return NextResponse.json(
        { error: `Please fill in: ${missingFields.join(', ')}`, step, requestId },
        { status: 400 }
      );
    }

    step = 'get_db';
    const sql = getDb();

    step = 'price_items';
    const pricedItems: Array<{
      productId: string | null;
      variantId: string | null;
      name: string;
      quantity: number;
      unitPriceMwk: number;
      subtotalMwk: number;
      customDetails: string | null;
    }> = [];

    for (const raw of items as OrderItemInput[]) {
      const qty = Math.max(1, Math.floor(Number(raw.quantity || 0)));
      if (!Number.isFinite(qty) || qty < 1) {
        return NextResponse.json({ error: 'Invalid item quantity', step, requestId }, { status: 400 });
      }

      const productId = String(raw.product_id || raw.productId || '').trim();
      if (!productId) {
        return NextResponse.json({ error: 'Missing product identifier', step, requestId }, { status: 400 });
      }

      const dbProduct = await queryOne<{
        id: string;
        name: string;
        price: number;
        status: string;
        stock_quantity: number;
      }>`
        SELECT id::text, name, price, status, stock_quantity
        FROM products
        WHERE id::text = ${productId}
        LIMIT 1
      `;

      if (!dbProduct) {
        return NextResponse.json({ error: 'One or more products were not found', step, requestId }, { status: 404 });
      }

      if (dbProduct.status === 'out_of_stock' || Number(dbProduct.stock_quantity ?? 0) < qty) {
        return NextResponse.json(
          { error: `${dbProduct.name} is out of stock or has insufficient quantity`, step, requestId },
          { status: 409 }
        );
      }

      let unitPriceMwk = Number(dbProduct.price);
      const variantId = raw.variant_id ?? raw.variantId ?? null;
      if (variantId) {
        const variant = await queryOne<{ price_delta: number | null; price: number | null }>`
          SELECT price_delta, price
          FROM product_variants
          WHERE id::text = ${String(variantId)} AND product_id::text = ${productId} AND is_active = true
          LIMIT 1
        `;
        if (variant?.price != null) {
          unitPriceMwk = Number(variant.price);
        } else if (variant?.price_delta != null) {
          unitPriceMwk += Number(variant.price_delta);
        }
      }

      pricedItems.push({
        productId: dbProduct.id,
        variantId: variantId ? String(variantId) : null,
        name: dbProduct.name || raw.product_name || raw.name || 'Product',
        quantity: qty,
        unitPriceMwk,
        subtotalMwk: unitPriceMwk * qty,
        customDetails: raw.custom_details ?? null,
      });
    }

    const subtotalMwk = pricedItems.reduce((sum, item) => sum + item.subtotalMwk, 0);

    step = 'delivery_method';
    let shippingCostMwk = 0;
    let resolvedDeliveryMethod = String(custom_delivery_method || 'Not specified');
    if (delivery_method_id != null) {
      const dm = await queryOne<{ name: string; fee: number | null }>`
        SELECT name, fee FROM delivery_methods WHERE id = ${Number(delivery_method_id)} LIMIT 1
      `;
      if (dm) {
        resolvedDeliveryMethod = dm.name;
        shippingCostMwk = Number(dm.fee ?? 0);
      }
    }

    step = 'payment_provider';
    let isAutomatic = false;
    let paymentInstructions = '';
    let resolvedPaymentMethod = String(payment_method || 'manual');
    if (payment_provider_id != null) {
      const provider = await queryOne<{
        type: string;
        instructions: string | null;
        name: string;
        account_name: string | null;
        account_number: string | null;
        branch: string | null;
      }>`
        SELECT type, instructions, name, account_name, account_number, branch
        FROM payment_providers
        WHERE id = ${Number(payment_provider_id)}
        LIMIT 1
      `;
      if (provider) {
        isAutomatic = provider.type === 'automatic';
        resolvedPaymentMethod = resolvedPaymentMethod || provider.name;
        paymentInstructions = isAutomatic
          ? provider.instructions || ''
          : `
            <strong>${provider.name}</strong><br/>
            ${provider.account_name ? `Account Name: ${provider.account_name}<br/>` : ''}
            ${provider.account_number ? `Account Number: ${provider.account_number}<br/>` : ''}
            ${provider.branch ? `Branch: ${provider.branch}<br/>` : ''}
            ${provider.instructions || ''}
          `;
      }
    }

    step = 'promo_lookup';
    let discountAmountMwk = 0;
    let appliedPromoCode: string | null = null;
    let appliedPromoId: number | null = null;
    const normalizedPromo = String(promo_code || '').trim().toUpperCase();

    if (normalizedPromo) {
      const promo = await queryOne<{
        id: number;
        code: string;
        discount_type: 'percentage' | 'fixed';
        discount_value: number;
        min_order_amount: number | null;
        max_uses: number | null;
        uses_count: number | null;
        per_user_limit: number | null;
        excluded_product_ids: string[] | null;
      }>`
        SELECT
          id,
          code,
          discount_type,
          discount_value,
          min_order_amount,
          max_uses,
          uses_count,
          per_user_limit,
          excluded_product_ids
        FROM promo_codes
        WHERE UPPER(code) = ${normalizedPromo}
          AND is_active = true
          AND (expires_at IS NULL OR expires_at > NOW())
          AND (start_date IS NULL OR start_date <= NOW())
        LIMIT 1
      `;

      if (!promo) {
        return NextResponse.json({ error: 'Invalid or expired promo code', step, requestId }, { status: 400 });
      }

      if (promo.max_uses && Number(promo.uses_count ?? 0) >= Number(promo.max_uses)) {
        return NextResponse.json({ error: 'Promo code has reached maximum uses', step, requestId }, { status: 400 });
      }

      if (Array.isArray(promo.excluded_product_ids) && promo.excluded_product_ids.length > 0) {
        const hasExcluded = pricedItems.some(
          (i) => i.productId && promo.excluded_product_ids!.includes(i.productId)
        );
        if (hasExcluded) {
          return NextResponse.json(
            { error: 'Promo code cannot be applied to items in your cart', step, requestId },
            { status: 400 }
          );
        }
      }

      const minOrder = Number(promo.min_order_amount ?? 0);
      if (subtotalMwk < minOrder) {
        return NextResponse.json(
          { error: `Minimum order of MWK ${minOrder.toLocaleString()} required for promo code`, step, requestId },
          { status: 400 }
        );
      }

      step = 'promo_usage_check';
      if (userId && Number(promo.per_user_limit ?? 0) > 0) {
        const usage = await queryOne<{ count: string }>`
          SELECT COUNT(*)::text AS count
          FROM promo_code_usage
          WHERE promo_code_id = ${promo.id} AND user_id::text = ${userId}
        `;
        if (Number(usage?.count ?? 0) >= Number(promo.per_user_limit)) {
          return NextResponse.json(
            { error: 'You have already used this promo code', step, requestId },
            { status: 400 }
          );
        }
      }

      discountAmountMwk =
        promo.discount_type === 'percentage'
          ? Math.round((subtotalMwk * Number(promo.discount_value)) / 100)
          : Math.min(subtotalMwk, Number(promo.discount_value));
      appliedPromoCode = promo.code;
      appliedPromoId = promo.id;
    }

    const normalizedReferral = String(referral_code || '').trim().toUpperCase() || null;

    const taxAmountMwk = 0;
    const totalAmountMwk = Math.max(0, subtotalMwk + shippingCostMwk - discountAmountMwk + taxAmountMwk);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const receiptToken = crypto.randomBytes(24).toString('hex');

    step = 'order_number';
    const lastOrder = await queryOne<{ order_number: string }>`
      SELECT order_number
      FROM orders
      WHERE order_number LIKE ${'SPC-' + dateStr + '-%'}
      ORDER BY order_number DESC
      LIMIT 1
    `;
    let nextSeq = 1;
    if (lastOrder?.order_number) {
      const lastPart = parseInt(lastOrder.order_number.split('-')[2] || '', 10);
      if (!Number.isNaN(lastPart)) nextSeq = lastPart + 1;
    }
    const orderNumber = `SPC-${dateStr}-${String(nextSeq).padStart(4, '0')}`;

    step = 'insert_order';
    const created = await queryOne<{ id: string }>`
      INSERT INTO orders (
        customer_name,
        customer_email,
        phone_number,
        delivery_address,
        payment_note,
        payment_method,
        subtotal,
        shipping_cost,
        discount_amount,
        tax_amount,
        total_amount,
        status,
        user_id,
        created_at,
        delivery_method,
        custom_delivery_method,
        payment_provider_id,
        payment_status,
        promo_code,
        referral_code,
        expires_at,
        order_number,
        receipt_token,
        currency
      ) VALUES (
        ${String(customer_name).trim()},
        ${String(customer_email).trim()},
        ${String(phone_number).trim()},
        ${resolvedLocation},
        ${notes || ''},
        ${resolvedPaymentMethod},
        ${subtotalMwk},
        ${shippingCostMwk},
        ${discountAmountMwk},
        ${taxAmountMwk},
        ${totalAmountMwk},
        'pending',
        ${userId},
        ${now.toISOString()},
        ${resolvedDeliveryMethod},
        ${custom_delivery_method || null},
        ${payment_provider_id ?? null},
        'pending',
        ${appliedPromoCode},
        ${normalizedReferral},
        ${expiresAt.toISOString()},
        ${orderNumber},
        ${receiptToken},
        ${currency || 'MWK'}
      )
      RETURNING id::text
    `;

    if (!created?.id) {
      return NextResponse.json({ error: 'Failed to create order', step, requestId }, { status: 500 });
    }

    const orderId = created.id;

    step = 'promo_usage_insert';
    if (appliedPromoId != null) {
      await sql`
        UPDATE promo_codes
        SET uses_count = COALESCE(uses_count, 0) + 1
        WHERE id = ${appliedPromoId}
      `.catch((err) => console.error(`[${requestId}] Promo usage increment failed:`, err));

      if (userId) {
        await sql`
          INSERT INTO promo_code_usage (promo_code_id, user_id, order_id)
          VALUES (${appliedPromoId}, ${userId}::uuid, ${orderId}::uuid)
          ON CONFLICT DO NOTHING
        `.catch(() => {});
      }
    }

    step = 'insert_order_items';
    for (const item of pricedItems) {
      await sql`
        INSERT INTO order_items (
          order_id, product_id, variant_id, product_name, quantity, unit_price_usd, subtotal_usd, custom_details
        ) VALUES (
          ${orderId}::uuid,
          ${item.productId}::uuid,
          ${item.variantId},
          ${item.name},
          ${item.quantity},
          ${item.unitPriceMwk},
          ${item.subtotalMwk},
          ${item.customDetails}
        )
      `;
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || '';
    const paymentUrl = `${appUrl}/checkout/payment?orderId=${orderId}&token=${receiptToken}`;
    const trackingUrl = `${appUrl}/track-order?ref=${encodeURIComponent(orderNumber)}`;

    step = 'system_settings';
    try {
      await queryAsArray`SELECT setting_key, setting_value FROM system_settings`;
    } catch {
      // Non-fatal
    }

    const displayCurrency = currency || 'MWK';
    const displayTotal = totalAmountMwk.toLocaleString();
    const placeholders = {
      customer_name: String(customer_name).trim(),
      order_number: orderNumber,
      total_amount: displayTotal,
      currency: displayCurrency,
      delivery_address: resolvedLocation,
      delivery_method: resolvedDeliveryMethod,
      payment_instructions: paymentInstructions,
      payment_url: paymentUrl,
      tracking_url: trackingUrl,
    };

    step = 'send_email';
    const templateName = isAutomatic ? 'order_confirmation_automatic' : 'payment_instructions';
    const template = await getEmailTemplate(templateName).catch(() => null);
    if (template) {
      await sendMail({
        to: String(customer_email).trim(),
        subject: renderEmailTemplate(template.subject, placeholders),
        text: `Order ${orderNumber} created. Total: ${displayCurrency} ${displayTotal}. Track: ${trackingUrl}`,
        html: renderEmailTemplate(template.html_template, placeholders),
      }).catch((err) => console.error(`[${requestId}] Email failed:`, err));
    } else {
      await sendMail({
        to: String(customer_email).trim(),
        subject: `Order ${orderNumber} — Complete Your Payment`,
        text: `Order ${orderNumber} created. Total: ${displayCurrency} ${displayTotal}. Pay: ${paymentUrl}`,
        html: `<p>Hello ${placeholders.customer_name},</p><p>Order <strong>${orderNumber}</strong> total: <strong>${displayCurrency} ${displayTotal}</strong>.</p><p><a href="${paymentUrl}">Complete Payment</a> · <a href="${trackingUrl}">Track Order</a></p><p>Support: ${SUPPORT_EMAIL}</p>`,
      }).catch((err) => console.error(`[${requestId}] Email failed:`, err));
    }

    return NextResponse.json({
      success: true,
      id: orderId,
      order_number: orderNumber,
      receipt_token: receiptToken,
      discount_amount: discountAmountMwk,
      promo_code: appliedPromoCode,
      total_amount: totalAmountMwk,
      currency: displayCurrency,
    });
  } catch (err: any) {
    console.error(`[${requestId}] Fatal error at step=${step}:`, err);
    return NextResponse.json(
      {
        error: `Something went wrong. Please contact support at ${SUPPORT_EMAIL}`,
        requestId,
        step,
        code: err?.code || err?.cause?.code || null,
        message: err?.message || String(err),
        detail: err?.detail || err?.cause?.detail || null,
        hint: err?.hint || err?.cause?.hint || null,
      },
      { status: 500 }
    );
  }
}
