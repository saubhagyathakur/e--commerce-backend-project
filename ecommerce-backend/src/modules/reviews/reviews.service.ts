import { z } from 'zod';
import { type DbClient, withTransaction } from '../../db/connection.js';
import { generateId } from '../../utils/crypto.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';

export const upsertReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(2).max(120),
  comment: z.string().trim().min(5).max(2000),
});

export const listReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const reviewProductParamSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
});

export const reviewDeleteParamSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
  reviewId: z.string().uuid('Invalid review ID'),
});

interface ReviewRow {
  id: string;
  product_id: string;
  user_id: string;
  user_name: string;
  rating: number;
  title: string;
  comment: string;
  is_verified_purchase: number;
  created_at: string;
  updated_at: string;
}

export class ReviewsService {
  constructor(private readonly db: DbClient) {}

  private recomputeProductRating(productId: string): void {
    const stats = this.db
      .prepare(
        `SELECT COALESCE(AVG(rating), 0) AS avg_rating, COUNT(*) AS review_count
         FROM reviews WHERE product_id = ?`,
      )
      .get(productId) as { avg_rating: number; review_count: number };

    this.db
      .prepare(
        `UPDATE products
         SET average_rating = ?, review_count = ?, updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(Number(stats.avg_rating.toFixed(2)), stats.review_count, productId);
  }

  listForProduct(productId: string, page: number, limit: number) {
    const product = this.db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
    if (!product) throw new NotFoundError('Product');

    const total = (
      this.db.prepare('SELECT COUNT(*) AS count FROM reviews WHERE product_id = ?').get(productId) as {
        count: number;
      }
    ).count;

    const offset = (page - 1) * limit;
    const rows = this.db
      .prepare(
        `SELECT r.*, u.name AS user_name
         FROM reviews r
         JOIN users u ON u.id = r.user_id
         WHERE r.product_id = ?
         ORDER BY r.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(productId, limit, offset) as unknown as ReviewRow[];

    return {
      items: rows.map((r) => ({
        id: r.id,
        productId: r.product_id,
        userId: r.user_id,
        authorName: r.user_name,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        isVerifiedPurchase: r.is_verified_purchase === 1,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  upsert(
    productId: string,
    userId: string,
    input: { rating: number; title: string; comment: string },
  ) {
    return withTransaction(this.db, () => {
      const product = this.db
        .prepare('SELECT id FROM products WHERE id = ? AND is_active = 1')
        .get(productId);
      if (!product) throw new NotFoundError('Product');

      const purchased = this.db
        .prepare(
          `SELECT 1 FROM order_items oi
           JOIN orders o ON o.id = oi.order_id
           WHERE o.user_id = ? AND oi.product_id = ? AND o.status != 'cancelled' AND o.payment_status = 'paid'
           LIMIT 1`,
        )
        .get(userId, productId);
      const isVerified = purchased ? 1 : 0;

      const existing = this.db
        .prepare('SELECT id FROM reviews WHERE product_id = ? AND user_id = ?')
        .get(productId, userId) as { id: string } | undefined;

      let reviewId: string;
      let created = false;
      if (existing) {
        reviewId = existing.id;
        this.db
          .prepare(
            `UPDATE reviews
             SET rating = ?, title = ?, comment = ?, is_verified_purchase = ?, updated_at = datetime('now')
             WHERE id = ?`,
          )
          .run(input.rating, input.title, input.comment, isVerified, reviewId);
      } else {
        reviewId = generateId();
        created = true;
        this.db
          .prepare(
            `INSERT INTO reviews (id, product_id, user_id, rating, title, comment, is_verified_purchase)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(reviewId, productId, userId, input.rating, input.title, input.comment, isVerified);
      }

      this.recomputeProductRating(productId);

      const row = this.db
        .prepare(
          `SELECT r.*, u.name AS user_name
           FROM reviews r
           JOIN users u ON u.id = r.user_id
           WHERE r.id = ?`,
        )
        .get(reviewId) as unknown as ReviewRow;

      return {
        created,
        review: {
          id: row.id,
          productId: row.product_id,
          userId: row.user_id,
          authorName: row.user_name,
          rating: row.rating,
          title: row.title,
          comment: row.comment,
          isVerifiedPurchase: row.is_verified_purchase === 1,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        },
      };
    });
  }

  delete(productId: string, reviewId: string, actorId: string, isAdmin: boolean): void {
    withTransaction(this.db, () => {
      const review = this.db
        .prepare('SELECT id, user_id FROM reviews WHERE id = ? AND product_id = ?')
        .get(reviewId, productId) as { id: string; user_id: string } | undefined;
      if (!review) throw new NotFoundError('Review');

      if (!isAdmin && review.user_id !== actorId) {
        throw new ForbiddenError('You can only delete your own reviews');
      }

      this.db.prepare('DELETE FROM reviews WHERE id = ?').run(reviewId);
      this.recomputeProductRating(productId);
    });
  }
}
