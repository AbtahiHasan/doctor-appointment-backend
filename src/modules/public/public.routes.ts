import { Router } from 'express';
import { validate } from '../../shared/validate';
import { publicController } from './public.controller';
import {
  listPublicDoctorsQuerySchema,
  publicIdParamSchema,
} from './public.validation';

const router = Router();

// Public, unauthenticated read-only endpoints for the marketing site.
router.get('/stats', publicController.stats);
router.get('/specializations', publicController.listSpecializations);
router.get('/doctors', validate(listPublicDoctorsQuerySchema, 'query'), publicController.listDoctors);
router.get('/doctors/:id', validate(publicIdParamSchema, 'params'), publicController.getDoctorById);

export default router;
