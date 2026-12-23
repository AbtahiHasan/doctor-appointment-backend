import { user_role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { specializationsController } from './specializations.controller';
import {
  createSpecializationSchema,
  idParamSchema,
  updateSpecializationSchema,
} from './specializations.validation';

const router = Router();

router.use(authenticate);
router.get('/', specializationsController.list);
router.get('/:id', validate(idParamSchema, 'params'), specializationsController.getById);
router.post('/', requireRole(user_role.ADMIN), validate(createSpecializationSchema), specializationsController.create);
router.patch('/:id', requireRole(user_role.ADMIN), validate(idParamSchema, 'params'), validate(updateSpecializationSchema), specializationsController.update);
router.delete('/:id', requireRole(user_role.ADMIN), validate(idParamSchema, 'params'), specializationsController.remove);

export default router;
