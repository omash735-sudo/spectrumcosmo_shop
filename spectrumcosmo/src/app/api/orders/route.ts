import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getDb, withTransaction } from '@/lib/db';
import { getUserFromRequest } from '@/lib/auth';

interface OrderItemInput {
  product_id?: string;
  id?: string;
  quantity: number;
  custom_details?: string | null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      customer_name,
      customer_email,
      phone_number,
      location,
      notes,
      items,
      custom_delivery_method,
      payment_provider_id,
      payment_method,
      promo_code,
      referral_code,
      currency = 'MWK',
      idempotency_key,
    } = body;

    if (!customer_name || !customer_email || !phone_number || !location || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (!custom_delivery_method || !String(custom_delivery_method).trim()) {
      return NextResponse.json({ error: 'Preferred courier is required' }, { status: 400 });
    }

    const sessionUser = getUserFromRequest(req);
    const orderId = crypto.randomUUID();
    const txRef = `SC-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const orderNumber = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    const result = await withTransaction(async (tx) => {
      let subtotal = 0;
      const pricedItems: Array<{
        productId: string;
        name: string;
        quantity: number;
        unitPrice: number;
        subtotal: number;
        customDetails: string | null;
      }> = [];

      for (const raw of items as OrderItemInput[]) {
        const productId = String(raw.product_id || raw.id || '');
        const quantity = Number(raw.quantity);
        if (!productId || !Number.isInteger(quantity) || quantity <= 0) {
          throw new Error('INVALID_ITEM');
        }

        const stockRes = await tx.query(
          `UPDATE products
           SET stock_quantity = stock_quantity - $1
           WHERE id::text = $2 AND stock_quantity >= $1
           RETURNING id, name, price`,
          [quantity, productId]
        );

        if (stockRes.rows.length === 0) {
          throw new Error(`OUT_OF_STOCK:${productId}`);
        }

        const row = stockRes.rows[0];
        const unitPrice = Number(row.price);
        const lineSubtotal = unitPrice * quantity;
        subtotal += lineSubtotal;

        pricedItems.push({
          productId: String(row.id),
          name: String(row.name),
          quantity,
          unitPrice,
          subtotal: lineSubtotal,
          customDetails: raw.custom_details ?? null,
        });
      }

      const discountAmount = 0; // Compute from promo_code table once wired
      const deliveryFee = 0;    // Compute from delivery method / courier rules
      const taxRate = 0.165;
      const taxAmount = Number(((subtotal - discountAmount + deliveryFee) * taxRate).toFixed(2));
      const totalAmount = Number((subtotal - discountAmount + deliveryFee + taxAmount).toFixed(2));

      await tx.query(
        `INSERT INTO orders (
          id, customer_name, customer_email, phone_number, delivery_address,
          payment_note, payment_method, total_amount, status, user_id,
          custom_delivery_method, delivery_fee, payment_provider_id,
          payment_status, promo_code, referral_code, discount_amount,
          tax_amount, expires_at, order_number, stock_deducted, currency, tx_ref
        ) VALUES (
          $1::uuid, $2, $3, $4, $5,
          $6, $7, $8, 'pending', $9,
          $10, $11, $12,
          'pending', $13, $14, $15,
          $16, $17::timestamptz, $18, true, $19, $20
        )`,
        [
          orderId,
          customer_name,
          customer_email,
          phone_number,
          location,
          notes || '',
          payment_method || 'pending',
          totalAmount,
          sessionUser?.id ?? null,
          custom_delivery_method,
          deliveryFee,
          payment_provider_id || null,
          promo_code || null,
          referral_code || null,
          discountAmount,
          taxAmount,
          expiresAt,
          orderNumber,
          currency,
          txRef,
        ]
      );

      for (const item of pricedItems) {
        await tx.query(
          `INSERT INTO order_items (
            order_id, product_name, quantity, unit_price_usd, subtotal_usd, custom_details
          ) VALUES ($1::uuid, $2, $3, $4, $5, $6)`,
          [orderId, item.name, item.quantity, item.unitPrice, item.subtotal, item.customDetails]
        );
      }

      return { orderId, orderNumber, totalAmount, currency, txRef, idempotency_key: idempotency_key ?? null };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    if (msg === 'INVALID_ITEM') {
      return NextResponse.json({ error: 'Invalid cart item payload' }, { status: 400 });
    }
    if (msg.startsWith('OUT_OF_STOCK:')) {
      return NextResponse.json({ error: 'Insufficient stock for one or more items' }, { status: 409 });
    }
    console.error('Order creation error:', err);
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  }
}
