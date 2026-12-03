import { Router } from 'express';
import type { RequestHandler } from 'express';
import { z } from 'zod';
import type { DbClient } from '../../db/connection.js';
import { validate } from '../../middleware/validate.js';
import { generateId } from '../../utils/crypto.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { calculateDiscountCents } from '../../utils/money.js';
import { sendSuccess } from '../../utils/response.js';

export const createCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, 'Coupon code can only contain letters, numbers, - and _'),
    description: z.string().trim().max(300).nullable().optional(),
    discountType: z.enum(['percentage', 'fixed']),
    discountValue: z.number().int().min(1),
    maxDiscountCents: z.number().int().min(1).nullable().optional(),
    minOrderCents: z.number().int().min(0).default(0),
    maxUses: z.number().int().min(1).nullable().optional(),
    startsAt: z.string().datetime().nullable().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    isActive: z.boolean().optional().default(true),
  })
  .refine(
    (data) => !(data.discountType === 'percentage' && data.discountValue > 100),
    { message: 'Percentage discountValue cannot exceed 100', path: ['discountValue'] },
  )
  .refine(
    (data) => !(data.startsAt && data.expiresAt && new Date(data.startsAt) >= new Date(data.expiresAt)),
    { message: 'expiresAt must be after startsAt', path: ['expiresAt'] },
  );

export const updateCouponSchema = z
  .object({
    description: z.string().trim().max(300).nullable().optional(),
    maxDiscountCents: z.number().int().min(1).nullable().optional(),
    minOrderCents: z.number().int().min(0).optional(),
    maxUses: z.number().int().min(1).nullable().optional(),
    startsAt: z.string().datetime().nullable().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const validateCouponSchema = z.object({
  code: z.string().trim().min(1).max(40),
  subtotalCents: z.number().int().min(0),
});

const couponIdParam = z.object({
  id: z.string().uuid('Invalid coupon ID'),
});

export interface CouponRow {
  id: string;
  code: string;
  description: string | null;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  max_discount_cents: number | null;
  min_order_cents: number;
  max_uses: number | null;
  used_count: number;
  starts_at: string | null;
  expires_at: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface CouponDto {
  id: string;
  code: string;
  description: string | null;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  maxDiscountCents: number | null;
  minOrderCents: number;
  maxUses: number | null;
  usedCount: number;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

function toCouponDto(row: CouponRow): CouponDto {
  return {
    id: row.id,
    code: row.code,
    description: row.description,
    discountType: row.discount_type,
    discountValue: row.discount_value,
    maxDiscountCents: row.max_discount_cents,
    minOrderCents: row.min_order_cents,
    maxUses: row.max_uses,
    usedCount: row.used_count,
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class CouponsService {
  constructor(private readonly db: DbClient) {}

  list(): CouponDto[] {
    const rows = this.db
      .prepare('SELECT * FROM coupons ORDER BY created_at DESC')
      .all() as unknown as CouponRow[];
    return rows.map(toCouponDto);
  }

  create(input: z.infer<typeof createCouponSchema>): CouponDto {
    const code = input.code.trim().toUpperCase();
    const dup = this.db.prepare('SELECT id FROM coupons WHERE code = ?').get(code);
    if (dup) throw new ConflictError('A coupon with this code already exists', 'COUPON_EXISTS');

    const id = generateId();
    this.db
      .prepare(
        `INSERT INTO coupons (
           id, code, description, discount_type, discount_value,
           max_discount_cents, min_order_cents, max_uses, starts_at, expires_at, is_active
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        code,
        input.description ?? null,
        input.discountType,
        input.discountValue,
        input.maxDiscountCents ?? null,
        input.minOrderCents,
        input.maxUses ?? null,
        input.startsAt ?? null,
        input.expiresAt ?? null,
        input.isActive ? 1 : 0,
      );

    const row = this.db.prepare('SELECT * FROM coupons WHERE id = ?').get(id) as unknown as CouponRow;
    return toCouponDto(row);
  }

  update(id: string, input: z.infer<typeof updateCouponSchema>): CouponDto {
    const current = this.db.prepare('SELECT * FROM coupons WHERE id = ?').get(id) as CouponRow | undefined;
    if (!current) throw new NotFoundError('Coupon');

    const nextStartsAt = input.startsAt !== undefined ? input.startsAt : current.starts_at;
    const nextExpiresAt = input.expiresAt !== undefined ? input.expiresAt : current.expires_at;
    if (nextStartsAt && nextExpiresAt && new Date(nextStartsAt) >= new Date(nextExpiresAt)) {
      throw new BadRequestError('expiresAt must be after startsAt');
    }

    this.db
      .prepare(
        `UPDATE coupons SET
           description = ?,
           max_discount_cents = ?,
           min_order_cents = ?,
           max_uses = ?,
           starts_at = ?,
           expires_at = ?,
           is_active = ?,
           updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(
        input.description !== undefined ? input.description : current.description,
        input.maxDiscountCents !== undefined ? input.maxDiscountCents : current.max_discount_cents,
        input.minOrderCents ?? current.min_order_cents,
        input.maxUses !== undefined ? input.maxUses : current.max_uses,
        nextStartsAt,
        nextExpiresAt,
        input.isActive !== undefined ? (input.isActive ? 1 : 0) : current.is_active,
        id,
      );

    const updated = this.db.prepare('SELECT * FROM coupons WHERE id = ?').get(id) as unknown as CouponRow;
    return toCouponDto(updated);
  }

  delete(id: string): void {
    const existing = this.db.prepare('SELECT id FROM coupons WHERE id = ?').get(id);
    if (!existing) throw new NotFoundError('Coupon');
    this.db.prepare('DELETE FROM coupons WHERE id = ?').run(id);
  }

  validateForOrder(rawCode: string, subtotalCents: number): { coupon: CouponRow; discountCents: number } {
    const code = rawCode.trim().toUpperCase();
    const coupon = this.db.prepare('SELECT * FROM coupons WHERE code = ?').get(code) as CouponRow | undefined;
    if (!coupon || coupon.is_active !== 1) {
      throw new BadRequestError('Invalid or inactive coupon code', undefined, 'INVALID_COUPON');
    }

    const now = Date.now();
    if (coupon.starts_at && new Date(coupon.starts_at).getTime() > now) {
      throw new BadRequestError('Coupon is not active yet', undefined, 'COUPON_NOT_STARTED');
    }
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= now) {
      throw new BadRequestError('Coupon has expired', undefined, 'COUPON_EXPIRED');
    }
    if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
      throw new ConflictError('Coupon usage limit has been reached', 'COUPON_LIMIT_REACHED');
    }
    if (subtotalCents < coupon.min_order_cents) {
      throw new BadRequestError(
        `Order subtotal must be at least ${coupon.min_order_cents} cents to use this coupon`,
        undefined,
        'COUPON_MIN_ORDER_NOT_MET',
      );
    }

    const discountCents = calculateDiscountCents(
      subtotalCents,
      coupon.discount_type,
      coupon.discount_value,
      coupon.max_discount_cents,
    );

    return { coupon, discountCents };
  }
}

export function createCouponsRouter(
  couponsService: CouponsService,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.post(
    '/validate',
    authenticate,
    validate({ body: validateCouponSchema }),
    (req, res) => {
      const { code, subtotalCents } = req.validated.body;
      const { coupon, discountCents } = couponsService.validateForOrder(code, subtotalCents);
      sendSuccess(res, {
        valid: true,
        code: coupon.code,
        discountType: coupon.discount_type,
        discountValue: coupon.discount_value,
        discountCents,
        finalSubtotalCents: Math.max(0, subtotalCents - discountCents),
      });
    },
  );

  return router;
}

export function createAdminCouponsRouter(
  couponsService: CouponsService,
  authenticate: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate, requireAdmin);

  router.get('/', (_req, res) => {
    sendSuccess(res, couponsService.list());
  });

  router.post('/', validate({ body: createCouponSchema }), (req, res) => {
    sendSuccess(res, couponsService.create(req.validated.body), 201);
  });

  router.patch('/:id', validate({ params: couponIdParam, body: updateCouponSchema }), (req, res) => {
    sendSuccess(res, couponsService.update(req.validated.params.id, req.validated.body));
  });

  router.delete('/:id', validate({ params: couponIdParam }), (req, res) => {
    couponsService.delete(req.validated.params.id);
    sendSuccess(res, { deleted: true });
  });

  return router;
}
