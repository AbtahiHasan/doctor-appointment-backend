import { user_role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { paymentsController } from './payments.controller';
import { initiatePaymentSchema } from './payments.validation';

const router = Router();

router.post('/initiate', authenticate, requireRole(user_role.PATIENT), validate(initiatePaymentSchema), paymentsController.initiate);

// SSLCommerz browser callbacks + IPN (public, gateway-signed by validation call)
router.post('/success', paymentsController.success);
router.post('/fail', paymentsController.fail);
router.post('/cancel', paymentsController.cancel);
router.post('/ipn', paymentsController.ipn);

export default router;
