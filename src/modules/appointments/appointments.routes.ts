import { user_role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { appointmentsController } from './appointments.controller';
import {
  cancelAppointmentSchema,
  createAppointmentSchema,
  idParamSchema,
  listAppointmentsQuerySchema,
  rejectAppointmentSchema,
} from './appointments.validation';

const router = Router();

router.use(authenticate);

// Patient routes
router.post('/', requireRole(user_role.PATIENT), validate(createAppointmentSchema), appointmentsController.book);
router.get('/me', requireRole(user_role.PATIENT), validate(listAppointmentsQuerySchema, 'query'), appointmentsController.listMine);
// Patients and doctors both cancel through this route; the controller picks
// the appropriate transition based on the caller's role.
router.patch('/:id/cancel', validate(idParamSchema, 'params'), validate(cancelAppointmentSchema), appointmentsController.cancel);
router.delete('/:id', requireRole(user_role.PATIENT), validate(idParamSchema, 'params'), appointmentsController.remove);

// Doctor routes
router.get('/doctor', requireRole(user_role.DOCTOR), validate(listAppointmentsQuerySchema, 'query'), appointmentsController.listForDoctor);
router.patch('/:id/confirm', requireRole(user_role.DOCTOR), validate(idParamSchema, 'params'), appointmentsController.confirm);
router.patch('/:id/reject', requireRole(user_role.DOCTOR), validate(idParamSchema, 'params'), validate(rejectAppointmentSchema), appointmentsController.reject);
router.patch('/:id/complete', requireRole(user_role.DOCTOR), validate(idParamSchema, 'params'), appointmentsController.complete);

// Keep this last so static paths like /doctor are matched first.
router.get('/:id', requireRole(user_role.PATIENT), validate(idParamSchema, 'params'), appointmentsController.getMine);

export default router;
