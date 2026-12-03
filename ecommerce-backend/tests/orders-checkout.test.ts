import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import { createAdminUser, createTestContext, registerUser } from './helpers.js';

const shippingAddress = {
  recipientName: 'Jordan Lee',
  phone: '+1-555-0192',
  line1: '500 Market St',
  city: 'San Francisco',
  state: 'CA',
  postalCode: '94105',
  country: 'US',
};

describe('Coupons, Idempotent Checkout, Orders, Reviews & Analytics', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.close();
  });

  it('executes transactional checkout with coupon, idempotency, payment failure rollback, and cancellation stock restore', async () => {
    const admin = await createAdminUser(ctx.app, ctx.db);
    const alice = await registerUser(ctx.app, { email: 'alice@shop.com' });
    const bob = await registerUser(ctx.app, { email: 'bob@shop.com' });

    const prodRes = await request(ctx.app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        sku: 'CAM-001',
        name: 'Mirrorless Camera',
        description: 'Full-frame mirrorless camera body',
        priceCents: 10000,
        stockQuantity: 3,
        lowStockThreshold: 2,
      });
    const productId = prodRes.body.data.id;

    const couponRes = await request(ctx.app)
      .post('/api/v1/admin/coupons')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        code: 'LAUNCH20',
        discountType: 'percentage',
        discountValue: 20,
        maxDiscountCents: 1500,
        minOrderCents: 5000,
        maxUses: 1,
      });
    assert.equal(couponRes.status, 201);

    await request(ctx.app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ productId, quantity: 2 });

    const failedCheckout = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({
        shippingAddress,
        couponCode: 'LAUNCH20',
        paymentMethod: 'card',
        paymentMode: 'simulate_failure',
      });
    assert.equal(failedCheckout.status, 422);
    assert.equal(failedCheckout.body.error.code, 'PAYMENT_FAILED');

    const prodAfterFail = await request(ctx.app).get(`/api/v1/products/${productId}`);
    assert.equal(prodAfterFail.body.data.stockQuantity, 3);

    const payload = {
      shippingAddress,
      couponCode: 'LAUNCH20',
      paymentMethod: 'card',
      paymentMode: 'capture',
    };

    const checkout1 = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'idem-checkout-1')
      .send(payload);
    assert.equal(checkout1.status, 201);

    const order = checkout1.body.data;
    assert.equal(order.subtotalCents, 20000);
    assert.equal(order.discountCents, 1500);
    assert.equal(order.shippingCents, 0);
    assert.equal(order.taxCents, 1480);
    assert.equal(order.totalCents, 19980);
    assert.equal(order.status, 'processing');
    assert.equal(order.paymentStatus, 'paid');

    const checkoutReplay = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'idem-checkout-1')
      .send(payload);
    assert.equal(checkoutReplay.status, 201);
    assert.equal(checkoutReplay.body.data.id, order.id);
    assert.equal(checkoutReplay.body.meta.idempotentReplay, true);

    const checkoutMismatch = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .set('Idempotency-Key', 'idem-checkout-1')
      .send({ ...payload, paymentMethod: 'upi' });
    assert.equal(checkoutMismatch.status, 409);
    assert.equal(checkoutMismatch.body.error.code, 'IDEMPOTENCY_KEY_MISMATCH');

    const prodAfterBuy = await request(ctx.app).get(`/api/v1/products/${productId}`);
    assert.equal(prodAfterBuy.body.data.stockQuantity, 1);

    const lowStock = await request(ctx.app)
      .get('/api/v1/admin/inventory/low-stock')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    assert.equal(lowStock.status, 200);
    assert.equal(lowStock.body.data.length, 1);

    const bobRead = await request(ctx.app)
      .get(`/api/v1/orders/${order.id}`)
      .set('Authorization', `Bearer ${bob.accessToken}`);
    assert.equal(bobRead.status, 403);

    const reviewRes = await request(ctx.app)
      .post(`/api/v1/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ rating: 5, title: 'Incredible camera', comment: 'Sharp autofocus and great battery life.' });
    assert.equal(reviewRes.status, 201);
    assert.equal(reviewRes.body.data.isVerifiedPurchase, true);

    const bobReview = await request(ctx.app)
      .post(`/api/v1/products/${productId}/reviews`)
      .set('Authorization', `Bearer ${bob.accessToken}`)
      .send({ rating: 3, title: 'Looks good', comment: 'Considering buying this next month.' });
    assert.equal(bobReview.status, 201);
    assert.equal(bobReview.body.data.isVerifiedPurchase, false);

    const prodWithRating = await request(ctx.app).get(`/api/v1/products/${productId}`);
    assert.equal(prodWithRating.body.data.averageRating, 4);
    assert.equal(prodWithRating.body.data.reviewCount, 2);

    const cancelRes = await request(ctx.app)
      .post(`/api/v1/orders/${order.id}/cancel`)
      .set('Authorization', `Bearer ${alice.accessToken}`)
      .send({ reason: 'Changed my mind' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.status, 'cancelled');
    assert.equal(cancelRes.body.data.paymentStatus, 'refunded');

    const prodRestored = await request(ctx.app).get(`/api/v1/products/${productId}`);
    assert.equal(prodRestored.body.data.stockQuantity, 3);
  });

  it('enforces order state machine, deferred payment, archiving ordered products, and analytics', async () => {
    const admin = await createAdminUser(ctx.app, ctx.db);
    const customer = await registerUser(ctx.app);

    const prod = await request(ctx.app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        sku: 'BOOK-001',
        name: 'Systems Engineering Book',
        description: 'Deep dive into distributed systems',
        priceCents: 3000,
        stockQuantity: 5,
      });
    const productId = prod.body.data.id;

    await request(ctx.app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ productId, quantity: 1 });

    const pendingOrder = await request(ctx.app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ shippingAddress, paymentMethod: 'card', paymentMode: 'pending' });
    assert.equal(pendingOrder.status, 201);
    assert.equal(pendingOrder.body.data.status, 'pending');
    assert.equal(pendingOrder.body.data.paymentStatus, 'pending');
    assert.equal(pendingOrder.body.data.shippingCents, 599);
    assert.equal(pendingOrder.body.data.taxCents, 240);
    assert.equal(pendingOrder.body.data.totalCents, 3839);

    const orderId = pendingOrder.body.data.id;

    // Simulated payment failure records failed attempt, then retry succeeds
    const failPay = await request(ctx.app)
      .post(`/api/v1/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ paymentMethod: 'card', simulateFailure: true });
    assert.equal(failPay.status, 422);

    const afterFailOrder = await request(ctx.app)
      .get(`/api/v1/orders/${orderId}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    assert.equal(afterFailOrder.body.data.paymentStatus, 'failed');
    assert.equal(afterFailOrder.body.data.payments[0].status, 'failed');

    const payRes = await request(ctx.app)
      .post(`/api/v1/orders/${orderId}/pay`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ paymentMethod: 'upi' });
    assert.equal(payRes.status, 200);
    assert.equal(payRes.body.data.paymentStatus, 'paid');
    assert.equal(payRes.body.data.status, 'processing');

    const shipRes = await request(ctx.app)
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'shipped' });
    assert.equal(shipRes.status, 200);
    assert.ok(shipRes.body.data.shippedAt);

    const lateCancel = await request(ctx.app)
      .post(`/api/v1/orders/${orderId}/cancel`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({});
    assert.equal(lateCancel.status, 409);

    const deliverRes = await request(ctx.app)
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'delivered' });
    assert.equal(deliverRes.status, 200);
    assert.ok(deliverRes.body.data.deliveredAt);

    const invalidTransition = await request(ctx.app)
      .patch(`/api/v1/admin/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ status: 'pending' });
    assert.equal(invalidTransition.status, 409);

    const deleteProd = await request(ctx.app)
      .delete(`/api/v1/products/${productId}`)
      .set('Authorization', `Bearer ${admin.accessToken}`);
    assert.equal(deleteProd.status, 200);
    assert.equal(deleteProd.body.data.archived, true);

    const analytics = await request(ctx.app)
      .get('/api/v1/admin/analytics')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    assert.equal(analytics.status, 200);
    assert.equal(analytics.body.data.revenue.totalRevenueCents, 3839);
    assert.equal(analytics.body.data.orders.byStatus.delivered, 1);
    assert.equal(analytics.body.data.topSellingProducts[0].productSku, 'BOOK-001');
  });
});
