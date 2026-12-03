import { Router } from 'express';
import type { RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/response.js';
import {
  addressBodySchema,
  addressUpdateSchema,
  adminListUsersQuerySchema,
  adminUpdateRoleSchema,
  adminUpdateStatusSchema,
  changePasswordSchema,
  updateProfileSchema,
  uuidParamSchema,
} from './users.schemas.js';
import type { UsersService } from './users.service.js';

export function createUsersRouter(usersService: UsersService, authenticate: RequestHandler): Router {
  const router = Router();

  router.use(authenticate);

  router.get('/me', (req, res) => {
    sendSuccess(res, usersService.getProfile(req.user!.id));
  });

  router.patch('/me', validate({ body: updateProfileSchema }), (req, res) => {
    sendSuccess(res, usersService.updateProfile(req.user!.id, req.validated.body));
  });

  router.post('/me/change-password', validate({ body: changePasswordSchema }), async (req, res) => {
    const { currentPassword, newPassword } = req.validated.body;
    await usersService.changePassword(req.user!.id, currentPassword, newPassword);
    sendSuccess(res, { passwordUpdated: true });
  });

  router.get('/me/addresses', (req, res) => {
    sendSuccess(res, usersService.listAddresses(req.user!.id));
  });

  router.post('/me/addresses', validate({ body: addressBodySchema }), (req, res) => {
    sendSuccess(res, usersService.createAddress(req.user!.id, req.validated.body), 201);
  });

  router.patch(
    '/me/addresses/:id',
    validate({ params: uuidParamSchema, body: addressUpdateSchema }),
    (req, res) => {
      sendSuccess(res, usersService.updateAddress(req.user!.id, req.validated.params.id, req.validated.body));
    },
  );

  router.delete('/me/addresses/:id', validate({ params: uuidParamSchema }), (req, res) => {
    usersService.deleteAddress(req.user!.id, req.validated.params.id);
    sendSuccess(res, { deleted: true });
  });

  return router;
}

export function createAdminUsersRouter(
  usersService: UsersService,
  authenticate: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate, requireAdmin);

  router.get('/', validate({ query: adminListUsersQuerySchema }), (req, res) => {
    const result = usersService.adminListUsers(req.validated.query);
    sendSuccess(res, result.items, 200, result.meta);
  });

  router.patch(
    '/:id/role',
    validate({ params: uuidParamSchema, body: adminUpdateRoleSchema }),
    (req, res) => {
      const updated = usersService.adminUpdateRole(
        req.user!.id,
        req.validated.params.id,
        req.validated.body.role,
      );
      sendSuccess(res, updated);
    },
  );

  router.patch(
    '/:id/status',
    validate({ params: uuidParamSchema, body: adminUpdateStatusSchema }),
    (req, res) => {
      const updated = usersService.adminUpdateStatus(
        req.user!.id,
        req.validated.params.id,
        req.validated.body.isActive,
      );
      sendSuccess(res, updated);
    },
  );

  return router;
}
