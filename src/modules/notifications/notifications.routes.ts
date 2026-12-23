import { Router } from 'express';
import { authenticate } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { notificationsController } from './notifications.controller';
import { idParamSchema } from './notifications.validation';

const router = Router();

router.use(authenticate);
router.get('/me', notificationsController.listMine);
router.patch('/:id/read', validate(idParamSchema, 'params'), notificationsController.markRead);

export default router;
