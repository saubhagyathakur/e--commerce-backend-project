import { Router } from 'express';
import type { RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import {
  categoryIdOrSlugParamSchema,
  categoryIdParamSchema,
  createCategorySchema,
  updateCategorySchema,
} from './categories.schemas.js';
import type { CategoriesService } from './categories.service.js';

export function createCategoriesRouter(
  categoriesService: CategoriesService,
  authenticate: RequestHandler,
  optionalAuthenticate: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();

  router.get('/', optionalAuthenticate, (req, res) => {
    const includeInactive = req.user?.role === 'admin' && req.query.includeInactive === 'true';
    sendSuccess(res, categoriesService.list(includeInactive));
  });

  router.get(
    '/:idOrSlug',
    optionalAuthenticate,
    validate({ params: categoryIdOrSlugParamSchema }),
    (req, res) => {
      const includeInactive = req.user?.role === 'admin';
      sendSuccess(res, categoriesService.getByIdOrSlug(req.validated.params.idOrSlug, includeInactive));
    },
  );

  router.post(
    '/',
    authenticate,
    requireAdmin,
    validate({ body: createCategorySchema }),
    (req, res) => {
      sendSuccess(res, categoriesService.create(req.validated.body), 201);
    },
  );

  router.patch(
    '/:id',
    authenticate,
    requireAdmin,
    validate({ params: categoryIdParamSchema, body: updateCategorySchema }),
    (req, res) => {
      sendSuccess(res, categoriesService.update(req.validated.params.id, req.validated.body));
    },
  );

  router.delete(
    '/:id',
    authenticate,
    requireAdmin,
    validate({ params: categoryIdParamSchema }),
    (req, res) => {
      categoriesService.delete(req.validated.params.id);
      sendSuccess(res, { deleted: true });
    },
  );

  return router;
}
