import { Router } from 'express';
import type { RequestHandler } from 'express';
import type { DbClient } from '../../db/connection.js';
import { sendSuccess } from '../../utils/response.js';
import type { ProductsService } from '../products/products.service.js';

export class AnalyticsService {
  constructor(private readonly db: DbClient) {}

  getDashboardSummary() {
    const revenueRow = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN payment_status = 'paid' AND status != 'cancelled' THEN total_cents ELSE 0 END), 0) AS total_revenue_cents,
           COUNT(*) AS total_orders,
           COALESCE(AVG(CASE WHEN status != 'cancelled' THEN total_cents END), 0) AS average_order_value_cents
         FROM orders`,
      )
      .get() as {
      total_revenue_cents: number;
      total_orders: number;
      average_order_value_cents: number;
    };

    const statusRows = this.db
      .prepare(`SELECT status, COUNT(*) AS count FROM orders GROUP BY status`)
      .all() as Array<{ status: string; count: number }>;

    const ordersByStatus: Record<string, number> = {
      pending: 0,
      processing: 0,
      shipped: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const row of statusRows) {
      ordersByStatus[row.status] = row.count;
    }

    const customerCount = (
      this.db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'customer'`).get() as {
        count: number;
      }
    ).count;

    const productStats = this.db
      .prepare(
        `SELECT
           COUNT(*) AS total_active_products,
           COALESCE(SUM(CASE WHEN stock_quantity <= low_stock_threshold THEN 1 ELSE 0 END), 0) AS low_stock_count,
           COALESCE(SUM(CASE WHEN stock_quantity = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock_count
         FROM products WHERE is_active = 1`,
      )
      .get() as {
      total_active_products: number;
      low_stock_count: number;
      out_of_stock_count: number;
    };

    const topSellingProducts = this.db
      .prepare(
        `SELECT
           oi.product_id AS productId,
           oi.product_name AS productName,
           oi.product_sku AS productSku,
           SUM(oi.quantity) AS unitsSold,
           SUM(oi.line_total_cents) AS revenueCents
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.status != 'cancelled'
         GROUP BY oi.product_id, oi.product_name, oi.product_sku
         ORDER BY unitsSold DESC, revenueCents DESC
         LIMIT 5`,
      )
      .all();

    return {
      revenue: {
        totalRevenueCents: revenueRow.total_revenue_cents,
        averageOrderValueCents: Math.round(revenueRow.average_order_value_cents),
      },
      orders: {
        total: revenueRow.total_orders,
        byStatus: ordersByStatus,
      },
      catalog: {
        activeProducts: productStats.total_active_products,
        lowStockCount: productStats.low_stock_count,
        outOfStockCount: productStats.out_of_stock_count,
      },
      customers: {
        total: customerCount,
      },
      topSellingProducts,
    };
  }
}

export function createAdminAnalyticsRouter(
  analyticsService: AnalyticsService,
  productsService: ProductsService,
  authenticate: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate, requireAdmin);

  router.get('/analytics', (_req, res) => {
    sendSuccess(res, analyticsService.getDashboardSummary());
  });

  router.get('/inventory/low-stock', (_req, res) => {
    sendSuccess(res, productsService.listLowStock());
  });

  return router;
}
