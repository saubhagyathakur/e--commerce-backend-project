import type { AppConfig } from '../../config/env.js';
import { type DbClient, withTransaction } from '../../db/connection.js';
import { generateId, generateOrderNumber, sha256 } from '../../utils/crypto.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnprocessableError,
} from '../../utils/errors.js';
import { calculateOrderTotals } from '../../utils/money.js';
import type { CouponsService } from '../coupons/coupons.module.js';

export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

interface OrderRow {
  id: string;
  order_number: string;
  user_id: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: string;
  subtotal_cents: number;
  discount_cents: number;
  shipping_cents: number;
  tax_cents: number;
  total_cents: number;
  coupon_id: string | null;
  coupon_code: string | null;
  shipping_address_json: string;
  notes: string | null;
  cancelled_reason: string | null;
  paid_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

interface OrderItemRow {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  product_sku: string;
  unit_price_cents: number;
  quantity: number;
  line_total_cents: number;
}

interface PaymentRow {
  id: string;
  order_id: string;
  amount_cents: number;
  currency: string;
  method: string;
  status: PaymentStatus;
  transaction_ref: string;
  failure_reason: string | null;
  created_at: string;
}

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export class OrdersService {
  constructor(
    private readonly db: DbClient,
    private readonly config: AppConfig,
    private readonly couponsService: CouponsService,
  ) {}

  private hydrateOrder(order: OrderRow) {
    const items = this.db
      .prepare('SELECT * FROM order_items WHERE order_id = ?')
      .all(order.id) as unknown as OrderItemRow[];
    const payments = this.db
      .prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC, rowid DESC')
      .all(order.id) as unknown as PaymentRow[];

    let shippingAddress: Record<string, unknown> = {};
    try {
      shippingAddress = JSON.parse(order.shipping_address_json);
    } catch {
      shippingAddress = {};
    }

    return {
      id: order.id,
      orderNumber: order.order_number,
      userId: order.user_id,
      status: order.status,
      paymentStatus: order.payment_status,
      paymentMethod: order.payment_method,
      subtotalCents: order.subtotal_cents,
      discountCents: order.discount_cents,
      shippingCents: order.shipping_cents,
      taxCents: order.tax_cents,
      totalCents: order.total_cents,
      couponCode: order.coupon_code,
      shippingAddress,
      notes: order.notes,
      cancelledReason: order.cancelled_reason,
      paidAt: order.paid_at,
      shippedAt: order.shipped_at,
      deliveredAt: order.delivered_at,
      cancelledAt: order.cancelled_at,
      createdAt: order.created_at,
      updatedAt: order.updated_at,
      items: items.map((i) => ({
        id: i.id,
        productId: i.product_id,
        productName: i.product_name,
        productSku: i.product_sku,
        unitPriceCents: i.unit_price_cents,
        quantity: i.quantity,
        lineTotalCents: i.line_total_cents,
      })),
      payments: payments.map((p) => ({
        id: p.id,
        amountCents: p.amount_cents,
        currency: p.currency,
        method: p.method,
        status: p.status,
        transactionRef: p.transaction_ref,
        failureReason: p.failure_reason,
        createdAt: p.created_at,
      })),
    };
  }

  checkout(
    userId: string,
    input: {
      addressId?: string;
      shippingAddress?: {
        recipientName: string;
        phone: string;
        line1: string;
        line2?: string | null;
        city: string;
        state: string;
        postalCode: string;
        country: string;
      };
      couponCode?: string;
      paymentMethod: 'card' | 'upi' | 'wallet' | 'cod';
      paymentMode: 'capture' | 'pending' | 'simulate_failure';
      notes?: string;
    },
    idempotencyKey?: string,
  ) {
    const cleanKey = idempotencyKey?.trim() ? idempotencyKey.trim().slice(0, 128) : undefined;
    const requestHash = sha256(JSON.stringify(input));

    return withTransaction(this.db, () => {
      if (cleanKey) {
        const existingKey = this.db
          .prepare('SELECT request_hash, status_code, response_json FROM idempotency_keys WHERE user_id = ? AND key = ?')
          .get(userId, cleanKey) as
          | { request_hash: string; status_code: number; response_json: string }
          | undefined;

        if (existingKey) {
          if (existingKey.request_hash !== requestHash) {
            throw new ConflictError(
              'Idempotency-Key was already used with a different request payload',
              'IDEMPOTENCY_KEY_MISMATCH',
            );
          }
          return {
            statusCode: existingKey.status_code,
            order: JSON.parse(existingKey.response_json),
            replayed: true,
          };
        }
      }

      if (input.paymentMode === 'simulate_failure') {
        throw new UnprocessableError(
          'Payment authorization declined by provider',
          [{ field: 'paymentMode', message: 'Simulated payment failure' }],
          'PAYMENT_FAILED',
        );
      }

      // 1. Resolve shipping address
      let resolvedAddress: Record<string, unknown>;
      if (input.addressId) {
        const addr = this.db
          .prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?')
          .get(input.addressId, userId) as any;
        if (!addr) {
          throw new NotFoundError('Shipping address');
        }
        resolvedAddress = {
          label: addr.label,
          recipientName: addr.recipient_name,
          phone: addr.phone,
          line1: addr.line1,
          line2: addr.line2,
          city: addr.city,
          state: addr.state,
          postalCode: addr.postal_code,
          country: addr.country,
        };
      } else {
        resolvedAddress = input.shippingAddress!;
      }

      // 2. Load cart items
      const cartItems = this.db
        .prepare(
          `SELECT ci.product_id, ci.quantity, p.name, p.sku, p.price_cents, p.stock_quantity, p.is_active
           FROM cart_items ci
           JOIN products p ON p.id = ci.product_id
           WHERE ci.user_id = ?`,
        )
        .all(userId) as Array<{
        product_id: string;
        quantity: number;
        name: string;
        sku: string;
        price_cents: number;
        stock_quantity: number;
        is_active: number;
      }>;

      if (cartItems.length === 0) {
        throw new BadRequestError('Cannot checkout with an empty cart', undefined, 'EMPTY_CART');
      }

      // 3. Atomically reserve/deduct inventory for every item
      let subtotalCents = 0;
      for (const item of cartItems) {
        if (item.is_active !== 1) {
          throw new ConflictError(`Product "${item.name}" is no longer available`, 'PRODUCT_UNAVAILABLE');
        }

        const stockUpdate = this.db
          .prepare(
            `UPDATE products
             SET stock_quantity = stock_quantity - ?, updated_at = datetime('now')
             WHERE id = ? AND is_active = 1 AND stock_quantity >= ?`,
          )
          .run(item.quantity, item.product_id, item.quantity);

        if (stockUpdate.changes === 0) {
          throw new ConflictError(
            `Insufficient stock for "${item.name}". Available: ${item.stock_quantity}, requested: ${item.quantity}`,
            'INSUFFICIENT_STOCK',
          );
        }

        subtotalCents += item.price_cents * item.quantity;
      }

      // 4. Validate and apply coupon atomically
      let couponId: string | null = null;
      let couponCode: string | null = null;
      let discountCents = 0;

      if (input.couponCode) {
        const validated = this.couponsService.validateForOrder(input.couponCode, subtotalCents);
        const couponInc = this.db
          .prepare(
            `UPDATE coupons
             SET used_count = used_count + 1, updated_at = datetime('now')
             WHERE id = ? AND is_active = 1 AND (max_uses IS NULL OR used_count < max_uses)`,
          )
          .run(validated.coupon.id);

        if (couponInc.changes === 0) {
          throw new ConflictError('Coupon usage limit has been reached', 'COUPON_LIMIT_REACHED');
        }

        couponId = validated.coupon.id;
        couponCode = validated.coupon.code;
        discountCents = validated.discountCents;
      }

      // 5. Calculate totals
      const totals = calculateOrderTotals({
        subtotalCents,
        discountCents,
        taxRateBps: this.config.TAX_RATE_BPS,
        freeShippingThresholdCents: this.config.FREE_SHIPPING_THRESHOLD_CENTS,
        flatShippingCents: this.config.FLAT_SHIPPING_CENTS,
      });

      const orderId = generateId();
      const orderNumber = generateOrderNumber();
      const isInstantCapture = input.paymentMethod !== 'cod' && input.paymentMode === 'capture';
      const orderStatus: OrderStatus = isInstantCapture ? 'processing' : 'pending';
      const paymentStatus: PaymentStatus = isInstantCapture ? 'paid' : 'pending';
      const paidAt = isInstantCapture ? new Date().toISOString() : null;

      this.db
        .prepare(
          `INSERT INTO orders (
             id, order_number, user_id, status, payment_status, payment_method,
             subtotal_cents, discount_cents, shipping_cents, tax_cents, total_cents,
             coupon_id, coupon_code, shipping_address_json, notes, paid_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          orderId,
          orderNumber,
          userId,
          orderStatus,
          paymentStatus,
          input.paymentMethod,
          totals.subtotalCents,
          totals.discountCents,
          totals.shippingCents,
          totals.taxCents,
          totals.totalCents,
          couponId,
          couponCode,
          JSON.stringify(resolvedAddress),
          input.notes ?? null,
          paidAt,
        );

      const insertItemStmt = this.db.prepare(
        `INSERT INTO order_items (
           id, order_id, product_id, product_name, product_sku, unit_price_cents, quantity, line_total_cents
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of cartItems) {
        insertItemStmt.run(
          generateId(),
          orderId,
          item.product_id,
          item.name,
          item.sku,
          item.price_cents,
          item.quantity,
          item.price_cents * item.quantity,
        );
      }

      this.db
        .prepare(
          `INSERT INTO payments (id, order_id, amount_cents, currency, method, status, transaction_ref)
           VALUES (?, ?, ?, 'USD', ?, ?, ?)`,
        )
        .run(
          generateId(),
          orderId,
          totals.totalCents,
          input.paymentMethod,
          paymentStatus,
          `TXN-${generateId().slice(0, 12).toUpperCase()}`,
        );

      // 6. Clear cart
      this.db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);

      const createdRow = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as unknown as OrderRow;
      const hydrated = this.hydrateOrder(createdRow);

      if (cleanKey) {
        this.db
          .prepare(
            `INSERT INTO idempotency_keys (user_id, key, request_hash, status_code, response_json)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .run(userId, cleanKey, requestHash, 201, JSON.stringify(hydrated));
      }

      return { statusCode: 201, order: hydrated, replayed: false };
    });
  }

  listUserOrders(
    userId: string,
    query: { status?: OrderStatus; paymentStatus?: PaymentStatus; page: number; limit: number },
  ) {
    return this.listOrdersInternal({ ...query, userId });
  }

  listAllOrders(query: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
    page: number;
    limit: number;
  }) {
    return this.listOrdersInternal(query);
  }

  private listOrdersInternal(query: {
    userId?: string;
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
    page: number;
    limit: number;
  }) {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (query.userId) {
      conditions.push('user_id = ?');
      params.push(query.userId);
    }
    if (query.status) {
      conditions.push('status = ?');
      params.push(query.status);
    }
    if (query.paymentStatus) {
      conditions.push('payment_status = ?');
      params.push(query.paymentStatus);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = (
      this.db.prepare(`SELECT COUNT(*) AS count FROM orders ${whereClause}`).get(...params) as {
        count: number;
      }
    ).count;

    const offset = (query.page - 1) * query.limit;
    const rows = this.db
      .prepare(`SELECT * FROM orders ${whereClause} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`)
      .all(...params, query.limit, offset) as unknown as OrderRow[];

    return {
      items: rows.map((row) => this.hydrateOrder(row)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  getById(orderId: string, actorId: string, isAdmin: boolean) {
    const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as OrderRow | undefined;
    if (!order) throw new NotFoundError('Order');
    if (!isAdmin && order.user_id !== actorId) {
      throw new ForbiddenError('You do not have access to this order');
    }
    return this.hydrateOrder(order);
  }

  payOrder(
    orderId: string,
    userId: string,
    input: { paymentMethod?: 'card' | 'upi' | 'wallet'; simulateFailure?: boolean },
  ) {
    const result = withTransaction(this.db, () => {
      const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as OrderRow | undefined;
      if (!order) throw new NotFoundError('Order');
      if (order.user_id !== userId) {
        throw new ForbiddenError('You can only pay for your own orders');
      }
      if (order.status === 'cancelled') {
        throw new ConflictError('Cannot pay for a cancelled order', 'ORDER_CANCELLED');
      }
      if (order.payment_status === 'paid') {
        throw new ConflictError('Order is already paid', 'ORDER_ALREADY_PAID');
      }

      const method = input.paymentMethod ?? order.payment_method;
      if (input.simulateFailure) {
        this.db
          .prepare(`UPDATE orders SET payment_status = 'failed', updated_at = datetime('now') WHERE id = ?`)
          .run(orderId);
        this.db
          .prepare(
            `INSERT INTO payments (id, order_id, amount_cents, currency, method, status, transaction_ref, failure_reason)
             VALUES (?, ?, ?, 'USD', ?, 'failed', ?, ?)`,
          )
          .run(
            generateId(),
            orderId,
            order.total_cents,
            method,
            `TXN-${generateId().slice(0, 12).toUpperCase()}`,
            'Simulated payment decline',
          );
        return { error: new UnprocessableError('Payment declined', undefined, 'PAYMENT_FAILED') } as const;
      }

      const paidAt = new Date().toISOString();
      const nextStatus: OrderStatus = order.status === 'pending' ? 'processing' : order.status;

      this.db
        .prepare(
          `UPDATE orders
           SET payment_status = 'paid',
               payment_method = ?,
               status = ?,
               paid_at = ?,
               updated_at = datetime('now')
           WHERE id = ?`,
        )
        .run(method, nextStatus, paidAt, orderId);

      this.db
        .prepare(
          `INSERT INTO payments (id, order_id, amount_cents, currency, method, status, transaction_ref)
           VALUES (?, ?, ?, 'USD', ?, 'paid', ?)`,
        )
        .run(
          generateId(),
          orderId,
          order.total_cents,
          method,
          `TXN-${generateId().slice(0, 12).toUpperCase()}`,
        );

      const updated = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as unknown as OrderRow;
      return { data: this.hydrateOrder(updated) } as const;
    });

    if ('error' in result) {
      throw result.error;
    }
    return result.data;
  }

  cancelOrder(orderId: string, actorId: string, isAdmin: boolean, reason?: string) {
    return withTransaction(this.db, () => {
      const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as OrderRow | undefined;
      if (!order) throw new NotFoundError('Order');
      if (!isAdmin && order.user_id !== actorId) {
        throw new ForbiddenError('You can only cancel your own orders');
      }

      if (order.status === 'cancelled') {
        throw new ConflictError('Order is already cancelled', 'ORDER_ALREADY_CANCELLED');
      }
      if (order.status === 'shipped' || order.status === 'delivered') {
        throw new ConflictError(
          `Cannot cancel an order that is already ${order.status}`,
          'ORDER_CANNOT_CANCEL',
        );
      }

      // Restore inventory
      const items = this.db
        .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
        .all(orderId) as Array<{ product_id: string; quantity: number }>;

      const restoreStmt = this.db.prepare(
        `UPDATE products SET stock_quantity = stock_quantity + ?, updated_at = datetime('now') WHERE id = ?`,
      );
      for (const item of items) {
        restoreStmt.run(item.quantity, item.product_id);
      }

      // Release coupon usage if used
      if (order.coupon_id) {
        this.db
          .prepare(
            `UPDATE coupons SET used_count = MAX(0, used_count - 1), updated_at = datetime('now') WHERE id = ?`,
          )
          .run(order.coupon_id);
      }

      const nextPaymentStatus: PaymentStatus =
        order.payment_status === 'paid' ? 'refunded' : order.payment_status;
      const cancelledAt = new Date().toISOString();

      this.db
        .prepare(
          `UPDATE orders
           SET status = 'cancelled',
               payment_status = ?,
               cancelled_reason = ?,
               cancelled_at = ?,
               updated_at = datetime('now')
           WHERE id = ?`,
        )
        .run(nextPaymentStatus, reason ?? 'Cancelled by request', cancelledAt, orderId);

      if (order.payment_status === 'paid') {
        this.db
          .prepare(
            `INSERT INTO payments (id, order_id, amount_cents, currency, method, status, transaction_ref)
             VALUES (?, ?, ?, 'USD', ?, 'refunded', ?)`,
          )
          .run(
            generateId(),
            orderId,
            order.total_cents,
            order.payment_method,
            `REF-${generateId().slice(0, 12).toUpperCase()}`,
          );
      }

      const updated = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as unknown as OrderRow;
      return this.hydrateOrder(updated);
    });
  }

  adminUpdateStatus(orderId: string, adminId: string, nextStatus: OrderStatus, reason?: string) {
    if (nextStatus === 'cancelled') {
      return this.cancelOrder(orderId, adminId, true, reason ?? 'Cancelled by admin');
    }

    return withTransaction(this.db, () => {
      const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as OrderRow | undefined;
      if (!order) throw new NotFoundError('Order');

      if (order.status === nextStatus) {
        return this.hydrateOrder(order);
      }

      const allowed = ALLOWED_TRANSITIONS[order.status];
      if (!allowed.includes(nextStatus)) {
        throw new ConflictError(
          `Invalid order status transition from "${order.status}" to "${nextStatus}"`,
          'INVALID_STATUS_TRANSITION',
        );
      }

      if (nextStatus === 'shipped' && order.payment_method !== 'cod' && order.payment_status !== 'paid') {
        throw new ConflictError(
          'Cannot ship an unpaid non-COD order',
          'ORDER_UNPAID',
        );
      }

      const now = new Date().toISOString();
      const shippedAt = nextStatus === 'shipped' ? now : order.shipped_at;
      const deliveredAt = nextStatus === 'delivered' ? now : order.delivered_at;
      const nextPaymentStatus =
        nextStatus === 'delivered' && order.payment_method === 'cod' && order.payment_status === 'pending'
          ? 'paid'
          : order.payment_status;
      const paidAt =
        nextStatus === 'delivered' && order.payment_method === 'cod' && !order.paid_at
          ? now
          : order.paid_at;

      this.db
        .prepare(
          `UPDATE orders
           SET status = ?,
               payment_status = ?,
               paid_at = ?,
               shipped_at = ?,
               delivered_at = ?,
               updated_at = datetime('now')
           WHERE id = ?`,
        )
        .run(nextStatus, nextPaymentStatus, paidAt, shippedAt, deliveredAt, orderId);

      const updated = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as unknown as OrderRow;
      return this.hydrateOrder(updated);
    });
  }
}
