import { type DbClient } from '../../db/connection.js';
import { generateId, slugify } from '../../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parent_id: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
  product_count?: number;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  parentId: string | null;
  isActive: boolean;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

function toCategoryDto(row: CategoryRow): CategoryDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    parentId: row.parent_id,
    isActive: row.is_active === 1,
    productCount: row.product_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class CategoriesService {
  constructor(private readonly db: DbClient) {}

  list(includeInactive = false): CategoryDto[] {
    const whereClause = includeInactive ? '' : 'WHERE c.is_active = 1';
    const rows = this.db
      .prepare(
        `SELECT c.*, COUNT(p.id) AS product_count
         FROM categories c
         LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
         ${whereClause}
         GROUP BY c.id
         ORDER BY c.name ASC`,
      )
      .all() as unknown as CategoryRow[];
    return rows.map(toCategoryDto);
  }

  getByIdOrSlug(idOrSlug: string, includeInactive = false): CategoryDto {
    const row = this.db
      .prepare(
        `SELECT c.*, COUNT(p.id) AS product_count
         FROM categories c
         LEFT JOIN products p ON p.category_id = c.id AND p.is_active = 1
         WHERE (c.id = ? OR c.slug = ?) ${includeInactive ? '' : 'AND c.is_active = 1'}
         GROUP BY c.id`,
      )
      .get(idOrSlug, idOrSlug) as CategoryRow | undefined;

    if (!row) throw new NotFoundError('Category');
    return toCategoryDto(row);
  }

  private assertNoParentCycle(categoryId: string, parentId: string | null): void {
    if (!parentId) return;
    if (parentId === categoryId) {
      throw new BadRequestError('A category cannot be its own parent', undefined, 'INVALID_PARENT');
    }

    let cursor: string | null = parentId;
    const visited = new Set<string>([categoryId]);
    while (cursor) {
      if (visited.has(cursor)) {
        throw new BadRequestError('Circular category hierarchy detected', undefined, 'CIRCULAR_CATEGORY');
      }
      visited.add(cursor);
      const parent = this.db.prepare('SELECT parent_id FROM categories WHERE id = ?').get(cursor) as
        | { parent_id: string | null }
        | undefined;
      if (!parent) {
        throw new NotFoundError('Parent category');
      }
      cursor = parent.parent_id;
    }
  }

  create(input: {
    name: string;
    slug?: string;
    description?: string | null;
    parentId?: string | null;
    isActive: boolean;
  }): CategoryDto {
    const id = generateId();
    const slug = input.slug ? slugify(input.slug) : slugify(input.name);
    if (!slug) {
      throw new BadRequestError('Could not derive a valid slug from category name');
    }

    const dup = this.db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug);
    if (dup) {
      throw new ConflictError('A category with this slug already exists', 'CATEGORY_SLUG_EXISTS');
    }

    if (input.parentId) {
      const parent = this.db.prepare('SELECT id FROM categories WHERE id = ?').get(input.parentId);
      if (!parent) throw new NotFoundError('Parent category');
    }

    this.db
      .prepare(
        `INSERT INTO categories (id, name, slug, description, parent_id, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.name.trim(), slug, input.description ?? null, input.parentId ?? null, input.isActive ? 1 : 0);

    return this.getByIdOrSlug(id, true);
  }

  update(
    id: string,
    input: Partial<{
      name: string;
      slug: string;
      description: string | null;
      parentId: string | null;
      isActive: boolean;
    }>,
  ): CategoryDto {
    const current = this.db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as CategoryRow | undefined;
    if (!current) throw new NotFoundError('Category');

    const nextSlug = input.slug !== undefined ? slugify(input.slug) : current.slug;
    if (!nextSlug) throw new BadRequestError('Invalid category slug');

    if (nextSlug !== current.slug) {
      const dup = this.db.prepare('SELECT id FROM categories WHERE slug = ? AND id != ?').get(nextSlug, id);
      if (dup) throw new ConflictError('A category with this slug already exists', 'CATEGORY_SLUG_EXISTS');
    }

    const nextParentId = input.parentId !== undefined ? input.parentId : current.parent_id;
    this.assertNoParentCycle(id, nextParentId);

    this.db
      .prepare(
        `UPDATE categories SET
           name = ?,
           slug = ?,
           description = ?,
           parent_id = ?,
           is_active = ?,
           updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(
        input.name !== undefined ? input.name.trim() : current.name,
        nextSlug,
        input.description !== undefined ? input.description : current.description,
        nextParentId,
        input.isActive !== undefined ? (input.isActive ? 1 : 0) : current.is_active,
        id,
      );

    return this.getByIdOrSlug(id, true);
  }

  delete(id: string): void {
    const existing = this.db.prepare('SELECT id FROM categories WHERE id = ?').get(id);
    if (!existing) throw new NotFoundError('Category');
    this.db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  }
}
