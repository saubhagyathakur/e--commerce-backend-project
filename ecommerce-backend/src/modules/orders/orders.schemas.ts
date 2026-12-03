import { z } from 'zod';

const inlineShippingAddressSchema = z.object({
  recipientName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(30),
  line1: z.string().trim().min(3).max(200),
  line2: z.string().trim().max(200).nullable().optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
  country: z.string().trim().min(2).max(60).default('US'),
});

export const createOrderSchema = z
  .object({
    addressId: z.string().uuid().optional(),
    shippingAddress: inlineShippingAddressSchema.optional(),
    couponCode: z.string().trim().min(1).max(40).optional(),
    paymentMethod: z.enum(['card', 'upi', 'wallet', 'cod']).default('card'),
    paymentMode: z.enum(['capture', 'pending', 'simulate_failure']).default('capture'),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => Boolean(data.addressId) !== Boolean(data.shippingAddress), {
    message: 'Provide exactly one of addressId or shippingAddress',
  });

export const listOrdersQuerySchema = z.object({
  status: z.enum(['pending', 'processing', 'shipped', 'delivered', 'cancelled']).optional(),
  paymentStatus: z.enum(['pending', 'paid', 'failed', 'refunded']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const orderIdParamSchema = z.object({
  id: z.string().uuid('Invalid order ID'),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(2).max(300).optional(),
});

export const payOrderSchema = z.object({
  paymentMethod: z.enum(['card', 'upi', 'wallet']).optional(),
  simulateFailure: z.boolean().optional().default(false),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['pending', 'processing', 'shipped', 'delivered', 'cancelled']),
  reason: z.string().trim().max(300).optional(),
});
