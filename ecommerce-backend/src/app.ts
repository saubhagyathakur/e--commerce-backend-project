import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { type AppConfig, config as defaultConfig } from './config/env.js';
import { createDatabase, type DbClient } from './db/connection.js';
import { initializeSchema } from './db/schema.js';
import { buildOpenApiSpec } from './docs/openapi.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestContext } from './middleware/requestContext.js';
import { AnalyticsService, createAdminAnalyticsRouter } from './modules/analytics/analytics.module.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { CartService, createCartRouter } from './modules/cart/cart.module.js';
import { createCategoriesRouter } from './modules/categories/categories.routes.js';
import { CategoriesService } from './modules/categories/categories.service.js';
import {
  CouponsService,
  createAdminCouponsRouter,
  createCouponsRouter,
} from './modules/coupons/coupons.module.js';
import { createAdminOrdersRouter, createOrdersRouter } from './modules/orders/orders.routes.js';
import { OrdersService } from './modules/orders/orders.service.js';
import { createProductsRouter } from './modules/products/products.routes.js';
import { ProductsService } from './modules/products/products.service.js';
import { createReviewsRouter } from './modules/reviews/reviews.routes.js';
import { ReviewsService } from './modules/reviews/reviews.service.js';
import { createAdminUsersRouter, createUsersRouter } from './modules/users/users.routes.js';
import { UsersService } from './modules/users/users.service.js';
import { createWishlistRouter, WishlistService } from './modules/wishlist/wishlist.module.js';
import { sendSuccess } from './utils/response.js';

export interface CreateAppOptions {
  db?: DbClient;
  config?: AppConfig;
}

export function createApp(options: CreateAppOptions = {}) {
  const cfg = options.config ?? defaultConfig;
  const ownsDb = !options.db;
  const db = options.db ?? createDatabase(cfg.DATABASE_PATH);
  initializeSchema(db);

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: cfg.CORS_ORIGIN === '*' ? true : cfg.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestContext);

  const generalLimiter = rateLimit({
    windowMs: cfg.RATE_LIMIT_WINDOW_MS,
    limit: cfg.RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => cfg.NODE_ENV === 'test',
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests, please try again later',
      },
    },
  });

  const authLimiter = rateLimit({
    windowMs: cfg.RATE_LIMIT_WINDOW_MS,
    limit: cfg.AUTH_RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => cfg.NODE_ENV === 'test',
    message: {
      success: false,
      error: {
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts, please try again later',
      },
    },
  });

  app.use('/api', generalLimiter);

  // Health & readiness probes
  app.get('/health', (_req, res) => {
    sendSuccess(res, {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/ready', (_req, res) => {
    db.prepare('SELECT 1 AS ok').get();
    sendSuccess(res, { status: 'ready', database: 'connected' });
  });

  // Services & middleware
  const { authenticate, optionalAuthenticate, requireRole } = createAuthMiddleware(db, cfg);
  const requireAdmin = requireRole('admin');

  const authService = new AuthService(db, cfg);
  const usersService = new UsersService(db);
  const categoriesService = new CategoriesService(db);
  const productsService = new ProductsService(db);
  const reviewsService = new ReviewsService(db);
  const wishlistService = new WishlistService(db);
  const cartService = new CartService(db);
  const couponsService = new CouponsService(db);
  const ordersService = new OrdersService(db, cfg, couponsService);
  const analyticsService = new AnalyticsService(db);

  // API v1
  const v1 = express.Router();

  v1.get('/openapi.json', (_req, res) => {
    res.json(buildOpenApiSpec());
  });

  v1.use('/auth', createAuthRouter(authService, authenticate, authLimiter));
  v1.use('/users', createUsersRouter(usersService, authenticate));
  v1.use('/categories', createCategoriesRouter(categoriesService, authenticate, optionalAuthenticate, requireAdmin));
  v1.use('/products/:productId/reviews', createReviewsRouter(reviewsService, authenticate));
  v1.use('/products', createProductsRouter(productsService, authenticate, optionalAuthenticate, requireAdmin));
  v1.use('/wishlist', createWishlistRouter(wishlistService, authenticate));
  v1.use('/cart', createCartRouter(cartService, authenticate));
  v1.use('/coupons', createCouponsRouter(couponsService, authenticate));
  v1.use('/orders', createOrdersRouter(ordersService, authenticate));

  // Admin routes
  v1.use('/admin/users', createAdminUsersRouter(usersService, authenticate, requireAdmin));
  v1.use('/admin/coupons', createAdminCouponsRouter(couponsService, authenticate, requireAdmin));
  v1.use('/admin/orders', createAdminOrdersRouter(ordersService, authenticate, requireAdmin));
  v1.use('/admin', createAdminAnalyticsRouter(analyticsService, productsService, authenticate, requireAdmin));

  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return {
    app,
    db,
    close: () => {
      if (ownsDb) {
        db.close();
      }
    },
  };
}
