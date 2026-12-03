import { Router } from 'express';
import type { RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import {
  adjustStockSchema,
  createProductSchema,
  listProductsQuerySchema,
  productIdOrSlugParamSchema,
  productIdParamSchema,
  updateProductSchema,
} from './products.schemas.js';
import type { ProductsService } from './products.service.js';

export function createProductsRouter(
  productsService: ProductsService,
  authenticate: RequestHandler,
  optionalAuthenticate: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();

  router.get(
    '/',
    optionalAuthenticate,
    validate({ query: listProductsQuerySchema }),
    (req, res) => {
      const isAdmin = req.user?.role === 'admin';
      const result = productsService.list(req.validated.query, isAdmin);
      sendSuccess(res, result.items, 200, result.meta);
    },
  );

  router.get(
    '/:idOrSlug',
    optionalAuthenticate,
    validate({ params: productIdOrSlugParamSchema }),
    (req, res) => {
      const isAdmin = req.user?.role === 'admin';
      sendSuccess(res, productsService.getByIdOrSlug(req.validated.params.idOrSlug, isAdmin));
    },
  );

  router.post(
    '/',
    authenticate,
    requireAdmin,
    validate({ body: createProductSchema }),
    (req, res) => {
      sendSuccess(res, productsService.create(req.validated.body), 201);
    },
  );

  router.patch(
    '/:id',
    authenticate,
    requireAdmin,
    validate({ params: productIdParamSchema, body: updateProductSchema }),
    (req, res) => {
      sendSuccess(res, productsService.update(req.validated.params.id, req.validated.body));
    },
  );

  router.patch(
    '/:id/stock',
    authenticate,
    requireAdmin,
    validate({ params: productIdParamSchema, body: adjustStockSchema }),
    (req, res) => {
      sendSuccess(res, productsService.adjustStock(req.validated.params.id, req.validated.body));
    },
  );

  router.delete(
    '/:id',
    authenticate,
    requireAdmin,
    validate({ params: productIdParamSchema }),
    (req, res) => {
      sendSuccess(res, productsService.delete(req.validated.params.id));
    },
  );

  return router;
}
