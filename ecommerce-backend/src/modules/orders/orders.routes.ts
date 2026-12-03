import { Router } from 'express';
import type { RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import {
  cancelOrderSchema,
  createOrderSchema,
  listOrdersQuerySchema,
  orderIdParamSchema,
  payOrderSchema,
  updateOrderStatusSchema,
} from './orders.schemas.js';
import type { OrdersService } from './orders.service.js';

export function createOrdersRouter(
  ordersService: OrdersService,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.post('/', validate({ body: createOrderSchema }), (req, res) => {
    const idempotencyKey = req.header('idempotency-key');
    const result = ordersService.checkout(req.user!.id, req.validated.body, idempotencyKey);
    sendSuccess(res, result.order, result.statusCode, result.replayed ? { idempotentReplay: true } : undefined);
  });

  router.get('/', validate({ query: listOrdersQuerySchema }), (req, res) => {
    const result = ordersService.listUserOrders(req.user!.id, req.validated.query);
    sendSuccess(res, result.items, 200, result.meta);
  });

  router.get('/:id', validate({ params: orderIdParamSchema }), (req, res) => {
    const order = ordersService.getById(
      req.validated.params.id,
      req.user!.id,
      req.user!.role === 'admin',
    );
    sendSuccess(res, order);
  });

  router.post(
    '/:id/pay',
    validate({ params: orderIdParamSchema, body: payOrderSchema }),
    (req, res) => {
      const order = ordersService.payOrder(req.validated.params.id, req.user!.id, req.validated.body);
      sendSuccess(res, order);
    },
  );

  router.post(
    '/:id/cancel',
    validate({ params: orderIdParamSchema, body: cancelOrderSchema }),
    (req, res) => {
      const order = ordersService.cancelOrder(
        req.validated.params.id,
        req.user!.id,
        req.user!.role === 'admin',
        req.validated.body.reason,
      );
      sendSuccess(res, order);
    },
  );

  return router;
}

export function createAdminOrdersRouter(
  ordersService: OrdersService,
  authenticate: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate, requireAdmin);

  router.get('/', validate({ query: listOrdersQuerySchema }), (req, res) => {
    const result = ordersService.listAllOrders(req.validated.query);
    sendSuccess(res, result.items, 200, result.meta);
  });

  router.patch(
    '/:id/status',
    validate({ params: orderIdParamSchema, body: updateOrderStatusSchema }),
    (req, res) => {
      const order = ordersService.adminUpdateStatus(
        req.validated.params.id,
        req.user!.id,
        req.validated.body.status,
        req.validated.body.reason,
      );
      sendSuccess(res, order);
    },
  );

  return router;
}
