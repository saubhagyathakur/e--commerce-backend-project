import { z } from 'zod';

export const createProductSchema = z.object({
  categoryId: z.string().uuid().nullable().optional(),
  sku: z.string().trim().min(2).max(64).regex(/^[A-Za-z0-9_-]+$/, 'SKU can only contain letters, numbers, - and _'),
  name: z.string().trim().min(2).max(160),
  slug: z.string().trim().min(2).max(160).regex(/^[a-z0-9-]+$/).optional(),
  description: z.string().trim().min(5).max(5000),
  priceCents: z.number().int().min(0),
  compareAtPriceCents: z.number().int().min(0).nullable().optional(),
  stockQuantity: z.number().int().min(0).default(0),
  lowStockThreshold: z.number().int().min(0).default(5),
  images: z.array(z.string().trim().url().max(500)).max(20).optional().default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  isActive: z.boolean().optional().default(true),
});

export const updateProductSchema = createProductSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const adjustStockSchema = z
  .object({
    stockQuantity: z.number().int().min(0).optional(),
    delta: z.number().int().optional(),
  })
  .refine(
    (data) => (data.stockQuantity !== undefined) !== (data.delta !== undefined),
    { message: 'Provide exactly one of stockQuantity or delta' },
  );

export const listProductsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  category: z.string().trim().max(120).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  includeInactive: z.enum(['true', 'false']).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'rating', 'name_asc']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const productIdParamSchema = z.object({
  id: z.string().uuid('Invalid product ID'),
});

export const productIdOrSlugParamSchema = z.object({
  idOrSlug: z.string().trim().min(1).max(160),
});
