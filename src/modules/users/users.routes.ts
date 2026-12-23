import { user_role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { usersController } from './users.controller';
import { updateMeSchema, userIdParamSchema } from './users.validation';

const router = Router();

router.use(authenticate);
router.patch('/me', validate(updateMeSchema), usersController.updateMe);
// NOTE: change-password lives under /api/auth (see auth.routes) because the
// refresh-token cookie is scoped to path /api/auth and the handler needs the
// current refresh token to keep this session alive.
router.get('/', requireRole(user_role.ADMIN), usersController.list);
router.get('/:id', validate(userIdParamSchema, 'params'), usersController.getById);

export default router;
