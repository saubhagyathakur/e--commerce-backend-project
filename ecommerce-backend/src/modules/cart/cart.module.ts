import { Router } from 'express';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import { type DbClient, withTransaction } from '../../db/connection.js';
import { validate } from '../../middleware/validate.js';
import { generateId } from '../../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const addCartItemSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
  quantity: z.number().int().min(1).max(100),
});

const updateCartItemSchema = z.object({
  quantity: z.number().int().min(0).max(100),
});

const cartProductParamSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
});

interface CartRow {
  id: string;
  product_id: string;
  quantity: number;
  name: string;
  slug: string;
  sku: string;
  price_cents: number;
  stock_quantity: number;
  is_active: number;
  images_json: string;
}

export interface CartItemDto {
  id: string;
  productId: string;
  sku: string;
  name: string;
  slug: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  availableStock: number;
  isAvailable: boolean;
  warning: string | null;
  image: string | null;
}

export interface CartDto {
  items: CartItemDto[];
  itemCount: number;
  subtotalCents: number;
  hasIssues: boolean;
}

export class CartService {
  constructor(private readonly db: DbClient) {}

  getCart(userId: string): CartDto {
    const rows = this.db
      .prepare(
        `SELECT ci.id, ci.product_id, ci.quantity,
                p.name, p.slug, p.sku, p.price_cents, p.stock_quantity, p.is_active, p.images_json
         FROM cart_items ci
         JOIN products p ON p.id = ci.product_id
         WHERE ci.user_id = ?
         ORDER BY ci.created_at ASC`,
      )
      .all(userId) as unknown as CartRow[];

    let subtotalCents = 0;
    let itemCount = 0;
    let hasIssues = false;

    const items: CartItemDto[] = rows.map((row) => {
      let images: string[] = [];
      try {
        const parsed = JSON.parse(row.images_json);
        if (Array.isArray(parsed)) images = parsed;
      } catch {
        images = [];
      }

      let warning: string | null = null;
      let isAvailable = true;
      if (row.is_active !== 1) {
        warning = 'Product is no longer available';
        isAvailable = false;
        hasIssues = true;
      } else if (row.stock_quantity < row.quantity) {
        warning =
          row.stock_quantity === 0
            ? 'Out of stock'
            : `Only ${row.stock_quantity} left in stock`;
        isAvailable = false;
        hasIssues = true;
      }

      const lineTotalCents = row.price_cents * row.quantity;
      subtotalCents += lineTotalCents;
      itemCount += row.quantity;

      return {
        id: row.id,
        productId: row.product_id,
        sku: row.sku,
        name: row.name,
        slug: row.slug,
        unitPriceCents: row.price_cents,
        quantity: row.quantity,
        lineTotalCents,
        availableStock: row.stock_quantity,
        isAvailable,
        warning,
        image: images[0] ?? null,
      };
    });

    return {
      items,
      itemCount,
      subtotalCents,
      hasIssues,
    };
  }

  addItem(userId: string, productId: string, quantity: number): CartDto {
    withTransaction(this.db, () => {
      const product = this.db
        .prepare('SELECT id, stock_quantity, is_active FROM products WHERE id = ?')
        .get(productId) as { id: string; stock_quantity: number; is_active: number } | undefined;

      if (!product || product.is_active !== 1) {
        throw new NotFoundError('Product');
      }

      const existing = this.db
        .prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
        .get(userId, productId) as { id: string; quantity: number } | undefined;

      const nextQty = (existing?.quantity ?? 0) + quantity;
      if (nextQty > 100) {
        throw new BadRequestError('Maximum quantity per item in cart is 100', undefined, 'MAX_CART_QTY');
      }
      if (nextQty > product.stock_quantity) {
        throw new ConflictError(
          `Insufficient stock. Requested ${nextQty}, available ${product.stock_quantity}`,
          'INSUFFICIENT_STOCK',
        );
      }

      if (existing) {
        this.db
          .prepare(`UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?`)
          .run(nextQty, existing.id);
      } else {
        this.db
          .prepare(`INSERT INTO cart_items (id, user_id, product_id, quantity) VALUES (?, ?, ?, ?)`)
          .run(generateId(), userId, productId, nextQty);
      }
    });

    return this.getCart(userId);
  }

  updateItem(userId: string, productId: string, quantity: number): CartDto {
    withTransaction(this.db, () => {
      const existing = this.db
        .prepare('SELECT id FROM cart_items WHERE user_id = ? AND product_id = ?')
        .get(userId, productId) as { id: string } | undefined;
      if (!existing) {
        throw new NotFoundError('Cart item');
      }

      if (quantity === 0) {
        this.db.prepare('DELETE FROM cart_items WHERE id = ?').run(existing.id);
        return;
      }

      const product = this.db
        .prepare('SELECT stock_quantity, is_active FROM products WHERE id = ?')
        .get(productId) as { stock_quantity: number; is_active: number } | undefined;

      if (!product || product.is_active !== 1) {
        throw new ConflictError('Product is no longer available', 'PRODUCT_UNAVAILABLE');
      }
      if (quantity > product.stock_quantity) {
        throw new ConflictError(
          `Insufficient stock. Requested ${quantity}, available ${product.stock_quantity}`,
          'INSUFFICIENT_STOCK',
        );
      }

      this.db
        .prepare(`UPDATE cart_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(quantity, existing.id);
    });

    return this.getCart(userId);
  }

  removeItem(userId: string, productId: string): CartDto {
    const result = this.db
      .prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?')
      .run(userId, productId);
    if (result.changes === 0) {
      throw new NotFoundError('Cart item');
    }
    return this.getCart(userId);
  }

  clearCart(userId: string): CartDto {
    this.db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
    return this.getCart(userId);
  }
}

export function createCartRouter(cartService: CartService, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', (req, res) => {
    sendSuccess(res, cartService.getCart(req.user!.id));
  });

  router.post('/items', validate({ body: addCartItemSchema }), (req, res) => {
    const { productId, quantity } = req.validated.body;
    sendSuccess(res, cartService.addItem(req.user!.id, productId, quantity));
  });

  router.patch(
    '/items/:productId',
    validate({ params: cartProductParamSchema, body: updateCartItemSchema }),
    (req, res) => {
      sendSuccess(
        res,
        cartService.updateItem(req.user!.id, req.validated.params.productId, req.validated.body.quantity),
      );
    },
  );

  router.delete('/items/:productId', validate({ params: cartProductParamSchema }), (req, res) => {
    sendSuccess(res, cartService.removeItem(req.user!.id, req.validated.params.productId));
  });

  router.delete('/', (req, res) => {
    sendSuccess(res, cartService.clearCart(req.user!.id));
  });

  return router;
}
