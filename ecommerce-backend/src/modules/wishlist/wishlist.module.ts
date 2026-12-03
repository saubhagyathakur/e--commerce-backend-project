import { Router } from 'express';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import type { DbClient } from '../../db/connection.js';
import { validate } from '../../middleware/validate.js';
import { NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { toProductDto } from '../products/products.service.js';

const productIdParam = z.object({
  productId: z.string().uuid('Invalid product ID'),
});

export class WishlistService {
  constructor(private readonly db: DbClient) {}

  list(userId: string) {
    const rows = this.db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug, w.created_at AS wishlisted_at
         FROM wishlists w
         JOIN products p ON p.id = w.product_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE w.user_id = ? AND p.is_active = 1
         ORDER BY w.created_at DESC`,
      )
      .all(userId) as any[];

    return rows.map((row) => ({
      addedAt: row.wishlisted_at,
      product: toProductDto(row),
    }));
  }

  add(userId: string, productId: string) {
    const product = this.db
      .prepare('SELECT id FROM products WHERE id = ? AND is_active = 1')
      .get(productId);
    if (!product) throw new NotFoundError('Product');

    this.db
      .prepare(`INSERT OR IGNORE INTO wishlists (user_id, product_id) VALUES (?, ?)`)
      .run(userId, productId);

    return this.list(userId);
  }

  remove(userId: string, productId: string) {
    this.db
      .prepare('DELETE FROM wishlists WHERE user_id = ? AND product_id = ?')
      .run(userId, productId);
    return this.list(userId);
  }
}

export function createWishlistRouter(
  wishlistService: WishlistService,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', (req, res) => {
    sendSuccess(res, wishlistService.list(req.user!.id));
  });

  router.post('/:productId', validate({ params: productIdParam }), (req, res) => {
    sendSuccess(res, wishlistService.add(req.user!.id, req.validated.params.productId), 201);
  });

  router.delete('/:productId', validate({ params: productIdParam }), (req, res) => {
    sendSuccess(res, wishlistService.remove(req.user!.id, req.validated.params.productId));
  });

  return router;
}
