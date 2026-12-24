import { user_role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { adminController } from './admin.controller';
import {
  idParamSchema,
  listAppointmentsQuerySchema,
  listDoctorsQuerySchema,
  listPatientsQuerySchema,
  listPaymentsQuerySchema,
  listUsersQuerySchema,
  updateDoctorApprovalSchema,
  updateDoctorSchema,
  updateUserSchema,
} from './admin.validation';

const router = Router();

router.use(authenticate, requireRole(user_role.ADMIN));

router.get('/stats', adminController.stats);

router.get('/doctors', validate(listDoctorsQuerySchema, 'query'), adminController.listDoctors);
router.patch(
  '/doctors/:id/approval',
  validate(idParamSchema, 'params'),
  validate(updateDoctorApprovalSchema),
  adminController.updateDoctorApproval,
);
router.patch(
  '/doctors/:id',
  validate(idParamSchema, 'params'),
  validate(updateDoctorSchema),
  adminController.updateDoctor,
);

router.get(
  '/appointments',
  validate(listAppointmentsQuerySchema, 'query'),
  adminController.listAppointments,
);
router.get(
  '/appointments/:id',
  validate(idParamSchema, 'params'),
  adminController.getAppointment,
);
router.delete(
  '/appointments/:id',
  validate(idParamSchema, 'params'),
  adminController.deleteAppointment,
);

router.get('/payments', validate(listPaymentsQuerySchema, 'query'), adminController.listPayments);

router.get('/patients', validate(listPatientsQuerySchema, 'query'), adminController.listPatients);

router.get('/users', validate(listUsersQuerySchema, 'query'), adminController.listUsers);
router.patch(
  '/users/:id',
  validate(idParamSchema, 'params'),
  validate(updateUserSchema),
  adminController.updateUser,
);

export default router;
