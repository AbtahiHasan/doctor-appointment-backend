import { user_role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { patientsController } from './patients.controller';
import { updatePatientProfileSchema } from './patients.validation';

const router = Router();

router.use(authenticate, requireRole(user_role.PATIENT));
router.get('/me', patientsController.getMyProfile);
router.patch('/me', validate(updatePatientProfileSchema), patientsController.updateMyProfile);

export default router;
