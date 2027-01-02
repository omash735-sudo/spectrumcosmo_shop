import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getVerifiedUser } from '@/lib/auth';
import { reserveStock, checkStockAvailability } from '@/lib/stock-manager';
import { sendVerificationEmail } from '@/lib/email';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const { user, error } = await getVerifiedUser(req);
  if (error || !user?.id) {
    return error ?? NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = String(user.id);
  const userName = user.name || 'Customer';
  const userEmail = user.email;

  const body = await req.json();
  const { items, deliveryMethodId, paymentMethod, totalAmount, address, phone } = body;

  if (!items?.length) {
    return NextResponse.json({ error: 'Cart is empty' }, { status: 400 });
  }

  // Check stock availability first (without reserving)
  const stockItems = items.map((item: any) => ({
    productId: item.id,
    quantity: item.quantity,
  }));

  const { available, unavailableItems } = await checkStockAvailability(stockItems);

  if (!available) {
    return NextResponse.json({
      error: 'Some items are out of stock',
      unavailableItems: unavailableItems.map((i) => i.productId),
    }, { status: 409 });
  }

  const sql = getDb();
  const orderId = crypto.randomUUID();

  await sql`BEGIN`;

  try {
    // Reserve stock
    const reservation = await reserveStock(stockItems, orderId);

    if (!reservation.success) {
      await sql`ROLLBACK`;
      return NextResponse.json({
        error: 'Stock reservation failed. Some items may be sold out.',
        failedItems: reservation.failedItems,
      }, { status: 409 });
    }

    // Get delivery method to get confirmation_days
    const [deliveryMethod] = await sql`
      SELECT confirmation_days FROM delivery_methods WHERE id = ${deliveryMethodId}
    `;
    const confirmationDays = Number(deliveryMethod?.confirmation_days) || 3;

    // Create order
    const [order] = await sql`
      INSERT INTO orders (
        id, user_id, customer_name, customer_email, phone_number, 
        delivery_address, total_amount, delivery_method_id, 
        payment_method, status, payment_status, created_at
      ) VALUES (
        ${orderId}::uuid, ${userId}::uuid, ${userName}, ${userEmail}, ${phone},
        ${address}, ${totalAmount}, ${deliveryMethodId},
        ${paymentMethod}, 'pending', 'pending', NOW()
      )
      RETURNING *
    `;

    // Create order items
    for (const item of items) {
      const unitPriceUsd = Number(item.priceUsd ?? 0);
      const quantity = Number(item.quantity ?? 1);
      await sql`
        INSERT INTO order_items (order_id, product_name, quantity, unit_price_usd, subtotal_usd)
        VALUES (${orderId}::uuid, ${item.name}, ${quantity}, ${unitPriceUsd}, ${unitPriceUsd * quantity})
      `;
    }

    // Pre-create delivery confirmation record with reminder schedule
    await sql`
      INSERT INTO delivery_confirmations (order_id, delivery_method_id, asked_at)
      VALUES (${orderId}::uuid, ${deliveryMethodId}, NOW() + (${confirmationDays} || ' days')::INTERVAL)
      ON CONFLICT (order_id) DO NOTHING
    `;

    await sql`COMMIT`;

    // Send order confirmation email
    await sendVerificationEmail(userEmail, userName, `order-${orderId}`);

    return NextResponse.json({
      success: true,
      orderId: order.id,
      paymentStatus: 'pending',
      message: 'Order created successfully. Awaiting payment confirmation.',
    });
  } catch (err: any) {
    await sql`ROLLBACK`;
    console.error('Checkout error:', err);
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  }
}
