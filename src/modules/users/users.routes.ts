import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { usersController } from './users.controller';
import { userIdParamSchema } from './users.validation';

const router = Router();

router.use(authenticate);
router.get('/', requireRole('ADMIN'), usersController.list);
router.get('/:id', validate(userIdParamSchema, 'params'), usersController.getById);

export default router;
