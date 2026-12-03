import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

export function createTestContext() {
  const cfg = loadConfig({
    NODE_ENV: 'test',
    DATABASE_PATH: ':memory:',
    JWT_ACCESS_SECRET: 'test-access-secret-value-at-least-32-chars',
    JWT_REFRESH_SECRET: 'test-refresh-secret-value-at-least-32-chars',
    TAX_RATE_BPS: 800,
    FREE_SHIPPING_THRESHOLD_CENTS: 5000,
    FLAT_SHIPPING_CENTS: 599,
  });

  const { app, db, close } = createApp({ config: cfg });
  return { app, db, close };
}

export async function registerUser(
  app: ReturnType<typeof createApp>['app'],
  overrides: Partial<{ email: string; password: string; name: string; phone: string }> = {},
) {
  const email = overrides.email ?? `user-${Math.random().toString(36).slice(2, 10)}@example.com`;
  const password = overrides.password ?? 'StrongPass123';
  const name = overrides.name ?? 'Test Customer';

  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ email, password, name, ...(overrides.phone ? { phone: overrides.phone } : {}) });

  return {
    res,
    email,
    password,
    user: res.body?.data?.user,
    accessToken: res.body?.data?.tokens?.accessToken as string,
    refreshToken: res.body?.data?.tokens?.refreshToken as string,
  };
}

export async function createAdminUser(
  app: ReturnType<typeof createApp>['app'],
  db: ReturnType<typeof createApp>['db'],
  email = 'admin@example.com',
) {
  const registered = await registerUser(app, { email, name: 'Admin User' });
  db.prepare(`UPDATE users SET role = 'admin' WHERE id = ?`).run(registered.user.id);
  const loginRes = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password: registered.password });

  return {
    user: loginRes.body.data.user,
    accessToken: loginRes.body.data.tokens.accessToken as string,
    refreshToken: loginRes.body.data.tokens.refreshToken as string,
  };
}
