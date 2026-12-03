import { type DbClient } from '../../db/connection.js';
import { generateId, slugify } from '../../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';

interface ProductRow {
  id: string;
  category_id: string | null;
  category_name?: string | null;
  category_slug?: string | null;
  sku: string;
  name: string;
  slug: string;
  description: string;
  price_cents: number;
  compare_at_price_cents: number | null;
  stock_quantity: number;
  low_stock_threshold: number;
  images_json: string;
  tags_json: string;
  is_active: number;
  average_rating: number;
  review_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProductDto {
  id: string;
  categoryId: string | null;
  category: { id: string; name: string; slug: string } | null;
  sku: string;
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  compareAtPriceCents: number | null;
  stockQuantity: number;
  lowStockThreshold: number;
  inStock: boolean;
  images: string[];
  tags: string[];
  isActive: boolean;
  averageRating: number;
  reviewCount: number;
  createdAt: string;
  updatedAt: string;
}

function safeJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toProductDto(row: ProductRow): ProductDto {
  return {
    id: row.id,
    categoryId: row.category_id,
    category:
      row.category_id && row.category_name && row.category_slug
        ? { id: row.category_id, name: row.category_name, slug: row.category_slug }
        : null,
    sku: row.sku,
    name: row.name,
    slug: row.slug,
    description: row.description,
    priceCents: row.price_cents,
    compareAtPriceCents: row.compare_at_price_cents,
    stockQuantity: row.stock_quantity,
    lowStockThreshold: row.low_stock_threshold,
    inStock: row.stock_quantity > 0,
    images: safeJsonArray(row.images_json),
    tags: safeJsonArray(row.tags_json),
    isActive: row.is_active === 1,
    averageRating: Number(row.average_rating.toFixed(2)),
    reviewCount: row.review_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class ProductsService {
  constructor(private readonly db: DbClient) {}

  list(
    query: {
      q?: string;
      category?: string;
      minPrice?: number;
      maxPrice?: number;
      inStock?: 'true' | 'false';
      includeInactive?: 'true' | 'false';
      sort: 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'name_asc';
      page: number;
      limit: number;
    },
    isAdmin: boolean,
  ) {
    if (query.minPrice !== undefined && query.maxPrice !== undefined && query.minPrice > query.maxPrice) {
      throw new BadRequestError('minPrice cannot be greater than maxPrice', undefined, 'INVALID_PRICE_RANGE');
    }

    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (!(isAdmin && query.includeInactive === 'true')) {
      conditions.push('p.is_active = 1');
    }

    if (query.q) {
      conditions.push(
        '(LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.sku) LIKE ? OR LOWER(p.tags_json) LIKE ?)',
      );
      const term = `%${query.q.toLowerCase()}%`;
      params.push(term, term, term, term);
    }

    if (query.category) {
      conditions.push('(c.id = ? OR c.slug = ?)');
      params.push(query.category, query.category);
    }

    if (query.minPrice !== undefined) {
      conditions.push('p.price_cents >= ?');
      params.push(query.minPrice);
    }

    if (query.maxPrice !== undefined) {
      conditions.push('p.price_cents <= ?');
      params.push(query.maxPrice);
    }

    if (query.inStock === 'true') {
      conditions.push('p.stock_quantity > 0');
    } else if (query.inStock === 'false') {
      conditions.push('p.stock_quantity = 0');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sortMap: Record<typeof query.sort, string> = {
      newest: 'p.created_at DESC, p.id DESC',
      price_asc: 'p.price_cents ASC, p.created_at DESC',
      price_desc: 'p.price_cents DESC, p.created_at DESC',
      rating: 'p.average_rating DESC, p.review_count DESC',
      name_asc: 'p.name ASC',
    };

    const total = (
      this.db
        .prepare(
          `SELECT COUNT(*) AS count
           FROM products p
           LEFT JOIN categories c ON c.id = p.category_id
           ${whereClause}`,
        )
        .get(...params) as { count: number }
    ).count;

    const offset = (query.page - 1) * query.limit;
    const rows = this.db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         ${whereClause}
         ORDER BY ${sortMap[query.sort]}
         LIMIT ? OFFSET ?`,
      )
      .all(...params, query.limit, offset) as unknown as ProductRow[];

    return {
      items: rows.map(toProductDto),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  getByIdOrSlug(idOrSlug: string, isAdmin: boolean): ProductDto {
    const row = this.db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE (p.id = ? OR p.slug = ?) ${isAdmin ? '' : 'AND p.is_active = 1'}`,
      )
      .get(idOrSlug, idOrSlug) as ProductRow | undefined;

    if (!row) throw new NotFoundError('Product');
    return toProductDto(row);
  }

  create(input: {
    categoryId?: string | null;
    sku: string;
    name: string;
    slug?: string;
    description: string;
    priceCents: number;
    compareAtPriceCents?: number | null;
    stockQuantity: number;
    lowStockThreshold: number;
    images: string[];
    tags: string[];
    isActive: boolean;
  }): ProductDto {
    if (
      input.compareAtPriceCents !== undefined &&
      input.compareAtPriceCents !== null &&
      input.compareAtPriceCents < input.priceCents
    ) {
      throw new BadRequestError(
        'compareAtPriceCents must be greater than or equal to priceCents',
        undefined,
        'INVALID_COMPARE_PRICE',
      );
    }

    if (input.categoryId) {
      const cat = this.db.prepare('SELECT id FROM categories WHERE id = ?').get(input.categoryId);
      if (!cat) throw new NotFoundError('Category');
    }

    const sku = input.sku.trim().toUpperCase();
    const slug = input.slug ? slugify(input.slug) : slugify(input.name);
    if (!slug) throw new BadRequestError('Could not generate valid slug from product name');

    if (this.db.prepare('SELECT id FROM products WHERE sku = ?').get(sku)) {
      throw new ConflictError('A product with this SKU already exists', 'SKU_EXISTS');
    }
    if (this.db.prepare('SELECT id FROM products WHERE slug = ?').get(slug)) {
      throw new ConflictError('A product with this slug already exists', 'PRODUCT_SLUG_EXISTS');
    }

    const id = generateId();
    this.db
      .prepare(
        `INSERT INTO products (
           id, category_id, sku, name, slug, description,
           price_cents, compare_at_price_cents, stock_quantity, low_stock_threshold,
           images_json, tags_json, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.categoryId ?? null,
        sku,
        input.name.trim(),
        slug,
        input.description.trim(),
        input.priceCents,
        input.compareAtPriceCents ?? null,
        input.stockQuantity,
        input.lowStockThreshold,
        JSON.stringify(input.images),
        JSON.stringify(input.tags),
        input.isActive ? 1 : 0,
      );

    return this.getByIdOrSlug(id, true);
  }

  update(
    id: string,
    input: Partial<{
      categoryId: string | null;
      sku: string;
      name: string;
      slug: string;
      description: string;
      priceCents: number;
      compareAtPriceCents: number | null;
      stockQuantity: number;
      lowStockThreshold: number;
      images: string[];
      tags: string[];
      isActive: boolean;
    }>,
  ): ProductDto {
    const current = this.db.prepare('SELECT * FROM products WHERE id = ?').get(id) as ProductRow | undefined;
    if (!current) throw new NotFoundError('Product');

    const nextPrice = input.priceCents ?? current.price_cents;
    const nextCompareAt =
      input.compareAtPriceCents !== undefined ? input.compareAtPriceCents : current.compare_at_price_cents;

    if (nextCompareAt !== null && nextCompareAt < nextPrice) {
      throw new BadRequestError(
        'compareAtPriceCents must be greater than or equal to priceCents',
        undefined,
        'INVALID_COMPARE_PRICE',
      );
    }

    if (input.categoryId) {
      const cat = this.db.prepare('SELECT id FROM categories WHERE id = ?').get(input.categoryId);
      if (!cat) throw new NotFoundError('Category');
    }

    const nextSku = input.sku !== undefined ? input.sku.trim().toUpperCase() : current.sku;
    const nextSlug = input.slug !== undefined ? slugify(input.slug) : current.slug;
    if (!nextSlug) throw new BadRequestError('Invalid product slug');

    if (nextSku !== current.sku && this.db.prepare('SELECT id FROM products WHERE sku = ? AND id != ?').get(nextSku, id)) {
      throw new ConflictError('A product with this SKU already exists', 'SKU_EXISTS');
    }
    if (
      nextSlug !== current.slug &&
      this.db.prepare('SELECT id FROM products WHERE slug = ? AND id != ?').get(nextSlug, id)
    ) {
      throw new ConflictError('A product with this slug already exists', 'PRODUCT_SLUG_EXISTS');
    }

    this.db
      .prepare(
        `UPDATE products SET
           category_id = ?,
           sku = ?,
           name = ?,
           slug = ?,
           description = ?,
           price_cents = ?,
           compare_at_price_cents = ?,
           stock_quantity = ?,
           low_stock_threshold = ?,
           images_json = ?,
           tags_json = ?,
           is_active = ?,
           updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(
        input.categoryId !== undefined ? input.categoryId : current.category_id,
        nextSku,
        input.name !== undefined ? input.name.trim() : current.name,
        nextSlug,
        input.description !== undefined ? input.description.trim() : current.description,
        nextPrice,
        nextCompareAt,
        input.stockQuantity ?? current.stock_quantity,
        input.lowStockThreshold ?? current.low_stock_threshold,
        input.images !== undefined ? JSON.stringify(input.images) : current.images_json,
        input.tags !== undefined ? JSON.stringify(input.tags) : current.tags_json,
        input.isActive !== undefined ? (input.isActive ? 1 : 0) : current.is_active,
        id,
      );

    return this.getByIdOrSlug(id, true);
  }

  adjustStock(id: string, input: { stockQuantity?: number; delta?: number }): ProductDto {
    const existing = this.db.prepare('SELECT id FROM products WHERE id = ?').get(id);
    if (!existing) throw new NotFoundError('Product');

    if (input.stockQuantity !== undefined) {
      this.db
        .prepare(`UPDATE products SET stock_quantity = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(input.stockQuantity, id);
    } else if (input.delta !== undefined) {
      const result = this.db
        .prepare(
          `UPDATE products
           SET stock_quantity = stock_quantity + ?, updated_at = datetime('now')
           WHERE id = ? AND stock_quantity + ? >= 0`,
        )
        .run(input.delta, id, input.delta);

      if (result.changes === 0) {
        throw new BadRequestError('Stock adjustment would result in negative inventory', undefined, 'NEGATIVE_STOCK');
      }
    }

    return this.getByIdOrSlug(id, true);
  }

  delete(id: string): { deleted: boolean; archived: boolean } {
    const existing = this.db.prepare('SELECT id FROM products WHERE id = ?').get(id);
    if (!existing) throw new NotFoundError('Product');

    const referenced = this.db
      .prepare('SELECT 1 FROM order_items WHERE product_id = ? LIMIT 1')
      .get(id);

    if (referenced) {
      // Soft-archive so historical order items remain valid
      this.db
        .prepare(`UPDATE products SET is_active = 0, updated_at = datetime('now') WHERE id = ?`)
        .run(id);
      return { deleted: false, archived: true };
    }

    this.db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return { deleted: true, archived: false };
  }

  listLowStock(): ProductDto[] {
    const rows = this.db
      .prepare(
        `SELECT p.*, c.name AS category_name, c.slug AS category_slug
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.is_active = 1 AND p.stock_quantity <= p.low_stock_threshold
         ORDER BY p.stock_quantity ASC, p.name ASC`,
      )
      .all() as unknown as ProductRow[];
    return rows.map(toProductDto);
  }
}
