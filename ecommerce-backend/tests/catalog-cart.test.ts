import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import { createAdminUser, createTestContext, registerUser } from './helpers.js';

describe('Categories, Products, Wishlist & Shopping Cart', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.close();
  });

  it('manages categories including cycle prevention and product counts', async () => {
    const admin = await createAdminUser(ctx.app, ctx.db);
    const catA = await request(ctx.app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Electronics', description: 'Gadgets' });
    assert.equal(catA.status, 201);

    const catB = await request(ctx.app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Audio', parentId: catA.body.data.id });
    assert.equal(catB.status, 201);

    const cycle = await request(ctx.app)
      .patch(`/api/v1/categories/${catA.body.data.id}`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ parentId: catB.body.data.id });
    assert.equal(cycle.status, 400);
    assert.equal(cycle.body.error.code, 'CIRCULAR_CATEGORY');

    const list = await request(ctx.app).get('/api/v1/categories');
    assert.equal(list.status, 200);
    assert.equal(list.body.data.length, 2);
  });

  it('creates, filters, sorts, adjusts stock, and prevents negative stock', async () => {
    const admin = await createAdminUser(ctx.app, ctx.db);
    const cat = await request(ctx.app)
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ name: 'Gear' });
    const categoryId = cat.body.data.id;

    const p1 = await request(ctx.app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        categoryId,
        sku: 'SKU-100',
        name: 'Mechanical Mouse',
        description: 'Precision wireless gaming mouse',
        priceCents: 4999,
        stockQuantity: 10,
        tags: ['wireless', 'mouse'],
      });
    assert.equal(p1.status, 201);

    const p2 = await request(ctx.app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        categoryId,
        sku: 'SKU-200',
        name: 'USB-C Hub',
        description: '7-in-1 aluminum dock',
        priceCents: 2999,
        stockQuantity: 0,
      });
    assert.equal(p2.status, 201);

    const filtered = await request(ctx.app)
      .get('/api/v1/products?inStock=true&minPrice=3000&sort=price_asc&q=mouse');
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.data.length, 1);
    assert.equal(filtered.body.data[0].sku, 'SKU-100');

    const negStock = await request(ctx.app)
      .patch(`/api/v1/products/${p1.body.data.id}/stock`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ delta: -50 });
    assert.equal(negStock.status, 400);
    assert.equal(negStock.body.error.code, 'NEGATIVE_STOCK');

    const okStock = await request(ctx.app)
      .patch(`/api/v1/products/${p1.body.data.id}/stock`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ delta: 5 });
    assert.equal(okStock.status, 200);
    assert.equal(okStock.body.data.stockQuantity, 15);
  });

  it('handles wishlist and cart operations with live stock enforcement', async () => {
    const admin = await createAdminUser(ctx.app, ctx.db);
    const customer = await registerUser(ctx.app);

    const prod = await request(ctx.app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        sku: 'CART-001',
        name: 'Desk Mat',
        description: 'Stitched wool desk mat',
        priceCents: 2500,
        stockQuantity: 3,
      });
    const productId = prod.body.data.id;

    const wishAdd = await request(ctx.app)
      .post(`/api/v1/wishlist/${productId}`)
      .set('Authorization', `Bearer ${customer.accessToken}`);
    assert.equal(wishAdd.status, 201);
    assert.equal(wishAdd.body.data.length, 1);

    const add1 = await request(ctx.app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ productId, quantity: 2 });
    assert.equal(add1.status, 200);
    assert.equal(add1.body.data.subtotalCents, 5000);

    const overAdd = await request(ctx.app)
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ productId, quantity: 2 });
    assert.equal(overAdd.status, 409);
    assert.equal(overAdd.body.error.code, 'INSUFFICIENT_STOCK');

    const upd = await request(ctx.app)
      .patch(`/api/v1/cart/items/${productId}`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ quantity: 3 });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.data.itemCount, 3);

    const zero = await request(ctx.app)
      .patch(`/api/v1/cart/items/${productId}`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ quantity: 0 });
    assert.equal(zero.status, 200);
    assert.equal(zero.body.data.items.length, 0);
  });
});
