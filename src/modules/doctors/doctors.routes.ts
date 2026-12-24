import { user_role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { doctorsController } from './doctors.controller';
import {
  createAvailabilitySchema,
  createDoctorSchema,
  generateSlotsSchema,
  idParamSchema,
  listDoctorsQuerySchema,
  listSlotsQuerySchema,
  updateMyProfileSchema,
} from './doctors.validation';

const router = Router();

router.use(authenticate);

// Own profile / availability (must come before /:id)
router.get('/me', requireRole(user_role.DOCTOR), doctorsController.getMyProfile);
router.patch('/me', requireRole(user_role.DOCTOR), validate(updateMyProfileSchema), doctorsController.updateMyProfile);
router.post('/me/availability', requireRole(user_role.DOCTOR), validate(createAvailabilitySchema), doctorsController.createAvailability);
router.get('/me/availability', requireRole(user_role.DOCTOR), doctorsController.listMyAvailability);
router.delete('/me/availability/:id', requireRole(user_role.DOCTOR), validate(idParamSchema, 'params'), doctorsController.deleteAvailability);

router.get('/', validate(listDoctorsQuerySchema, 'query'), doctorsController.list);
router.post('/', requireRole(user_role.ADMIN), validate(createDoctorSchema), doctorsController.create);
router.get('/:id', validate(idParamSchema, 'params'), doctorsController.getById);
router.delete(
  '/:id',
  requireRole(user_role.ADMIN),
  validate(idParamSchema, 'params'),
  doctorsController.remove,
);
router.post(
  '/:id/slots/generate',
  requireRole(user_role.DOCTOR, user_role.ADMIN),
  validate(idParamSchema, 'params'),
  validate(generateSlotsSchema),
  doctorsController.generateSlots,
);
router.get('/:id/slots', validate(idParamSchema, 'params'), validate(listSlotsQuerySchema, 'query'), doctorsController.listSlots);

export default router;
