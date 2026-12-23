import { Router } from 'express';
import { validate } from '../../shared/validate';
import { usersController } from './users.controller';
import { userIdParamSchema } from './users.validation';

const router = Router();

router.get('/', usersController.list);
router.get('/:id', validate(userIdParamSchema, 'params'), usersController.getById);

export default router;
