import { Router } from 'express';
import type { RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import {
  listReviewsQuerySchema,
  reviewDeleteParamSchema,
  reviewProductParamSchema,
  ReviewsService,
  upsertReviewSchema,
} from './reviews.service.js';

export function createReviewsRouter(
  reviewsService: ReviewsService,
  authenticate: RequestHandler,
): Router {
  const router = Router({ mergeParams: true });

  router.get(
    '/',
    validate({ params: reviewProductParamSchema, query: listReviewsQuerySchema }),
    (req, res) => {
      const { productId } = req.validated.params;
      const { page, limit } = req.validated.query;
      const result = reviewsService.listForProduct(productId, page, limit);
      sendSuccess(res, result.items, 200, result.meta);
    },
  );

  router.post(
    '/',
    authenticate,
    validate({ params: reviewProductParamSchema, body: upsertReviewSchema }),
    (req, res) => {
      const result = reviewsService.upsert(
        req.validated.params.productId,
        req.user!.id,
        req.validated.body,
      );
      sendSuccess(res, result.review, result.created ? 201 : 200);
    },
  );

  router.delete(
    '/:reviewId',
    authenticate,
    validate({ params: reviewDeleteParamSchema }),
    (req, res) => {
      reviewsService.delete(
        req.validated.params.productId,
        req.validated.params.reviewId,
        req.user!.id,
        req.user!.role === 'admin',
      );
      sendSuccess(res, { deleted: true });
    },
  );

  return router;
}
