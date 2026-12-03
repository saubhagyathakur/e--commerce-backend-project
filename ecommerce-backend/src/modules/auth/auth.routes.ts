import { Router } from 'express';
import type { RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import { loginSchema, logoutSchema, refreshSchema, registerSchema } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

export function createAuthRouter(
  authService: AuthService,
  authenticate: RequestHandler,
  authRateLimiter: RequestHandler,
): Router {
  const router = Router();

  router.post(
    '/register',
    authRateLimiter,
    validate({ body: registerSchema }),
    async (req, res) => {
      const result = await authService.register(req.validated.body);
      sendSuccess(res, result, 201);
    },
  );

  router.post(
    '/login',
    authRateLimiter,
    validate({ body: loginSchema }),
    async (req, res) => {
      const result = await authService.login(req.validated.body);
      sendSuccess(res, result, 200);
    },
  );

  router.post(
    '/refresh',
    authRateLimiter,
    validate({ body: refreshSchema }),
    (req, res) => {
      const result = authService.refresh(req.validated.body.refreshToken);
      sendSuccess(res, result, 200);
    },
  );

  router.post(
    '/logout',
    authenticate,
    validate({ body: logoutSchema }),
    (req, res) => {
      const result = authService.logout(req.user!.id, req.validated.body);
      sendSuccess(res, result, 200);
    },
  );

  return router;
}
