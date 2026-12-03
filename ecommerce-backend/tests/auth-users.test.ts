import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import { createAdminUser, createTestContext, registerUser } from './helpers.js';

describe('System, Auth, Users, Addresses & RBAC', () => {
  let ctx: ReturnType<typeof createTestContext>;

  beforeEach(() => {
    ctx = createTestContext();
  });

  afterEach(() => {
    ctx.close();
  });

  it('serves health, readiness, OpenAPI spec, and standardizes 404/400 errors', async () => {
    const health = await request(ctx.app).get('/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.data.status, 'ok');
    assert.ok(health.headers['x-request-id']);

    const ready = await request(ctx.app).get('/ready');
    assert.equal(ready.status, 200);
    assert.equal(ready.body.data.database, 'connected');

    const openapi = await request(ctx.app).get('/api/v1/openapi.json');
    assert.equal(openapi.status, 200);
    assert.equal(openapi.body.openapi, '3.0.3');

    const missing = await request(ctx.app).get('/api/v1/does-not-exist');
    assert.equal(missing.status, 404);
    assert.equal(missing.body.success, false);
    assert.equal(missing.body.error.code, 'ROUTE_NOT_FOUND');

    const badJson = await request(ctx.app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    assert.equal(badJson.status, 400);
    assert.equal(badJson.body.error.code, 'INVALID_JSON');
  });

  it('registers, prevents duplicate email, logs in, rotates refresh tokens, and detects token reuse', async () => {
    const first = await registerUser(ctx.app, { email: 'Alice@Example.com' });
    assert.equal(first.res.status, 201);
    assert.equal(first.user.email, 'alice@example.com');
    assert.equal(first.user.role, 'customer');
    assert.equal(first.user.passwordHash, undefined);

    const dup = await registerUser(ctx.app, { email: 'alice@example.com' });
    assert.equal(dup.res.status, 409);
    assert.equal(dup.res.body.error.code, 'EMAIL_EXISTS');

    const weak = await registerUser(ctx.app, { email: 'bob@example.com', password: 'weak' });
    assert.equal(weak.res.status, 400);
    assert.equal(weak.res.body.error.code, 'VALIDATION_ERROR');

    const badLogin = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'alice@example.com', password: 'WrongPassword1' });
    assert.equal(badLogin.status, 401);

    const refresh1 = await request(ctx.app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken });
    assert.equal(refresh1.status, 200);
    const rotatedRefresh = refresh1.body.data.tokens.refreshToken;
    assert.notEqual(rotatedRefresh, first.refreshToken);

    const replay = await request(ctx.app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken });
    assert.equal(replay.status, 401);
    assert.equal(replay.body.error.code, 'TOKEN_REUSE_DETECTED');

    const afterCompromise = await request(ctx.app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotatedRefresh });
    assert.equal(afterCompromise.status, 401);
  });

  it('manages profile, password change (revoking sessions), and shipping addresses', async () => {
    const user = await registerUser(ctx.app);

    const profileRes = await request(ctx.app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'Updated Name', phone: '+1-555-2222' });
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.name, 'Updated Name');

    const addr1 = await request(ctx.app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        label: 'Home',
        recipientName: 'Updated Name',
        phone: '+1-555-2222',
        line1: '100 Main St',
        city: 'Austin',
        state: 'TX',
        postalCode: '78701',
      });
    assert.equal(addr1.status, 201);
    assert.equal(addr1.body.data.isDefault, true);

    const addr2 = await request(ctx.app)
      .post('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({
        label: 'Office',
        recipientName: 'Updated Name',
        phone: '+1-555-3333',
        line1: '200 Congress Ave',
        city: 'Austin',
        state: 'TX',
        postalCode: '78702',
        isDefault: true,
      });
    assert.equal(addr2.status, 201);
    assert.equal(addr2.body.data.isDefault, true);

    const delRes = await request(ctx.app)
      .delete(`/api/v1/users/me/addresses/${addr2.body.data.id}`)
      .set('Authorization', `Bearer ${user.accessToken}`);
    assert.equal(delRes.status, 200);

    const listRes = await request(ctx.app)
      .get('/api/v1/users/me/addresses')
      .set('Authorization', `Bearer ${user.accessToken}`);
    assert.equal(listRes.body.data.length, 1);
    assert.equal(listRes.body.data[0].isDefault, true);

    const pwRes = await request(ctx.app)
      .post('/api/v1/users/me/change-password')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ currentPassword: user.password, newPassword: 'NewStrongPassword99' });
    assert.equal(pwRes.status, 200);

    const refreshAfterPw = await request(ctx.app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: user.refreshToken });
    assert.equal(refreshAfterPw.status, 401);
  });

  it('enforces RBAC and immediate account suspension', async () => {
    const customer = await registerUser(ctx.app);
    const admin = await createAdminUser(ctx.app, ctx.db);

    const forbidden = await request(ctx.app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${customer.accessToken}`);
    assert.equal(forbidden.status, 403);

    const selfSuspend = await request(ctx.app)
      .patch(`/api/v1/admin/users/${admin.user.id}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ isActive: false });
    assert.equal(selfSuspend.status, 403);

    const suspend = await request(ctx.app)
      .patch(`/api/v1/admin/users/${customer.user.id}/status`)
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({ isActive: false });
    assert.equal(suspend.status, 200);
    assert.equal(suspend.body.data.isActive, false);

    const blocked = await request(ctx.app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${customer.accessToken}`);
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.error.code, 'ACCOUNT_SUSPENDED');
  });
});
