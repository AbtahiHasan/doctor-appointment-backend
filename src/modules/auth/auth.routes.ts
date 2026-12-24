import { Router } from 'express';
import { authenticate } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { usersController } from '../users/users.controller';
import { changePasswordSchema } from '../users/users.validation';
import { authController } from './auth.controller';
import {
  exchangeCodeSchema,
  loginSchema,
  refreshTokenSchema,
  registerSchema,
} from './auth.validation';

const router = Router();

// Body token is optional so the transitional cookie fallback keeps working.
const optionalRefreshTokenSchema = refreshTokenSchema.partial();

router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);
router.get('/google', authController.google);
router.get('/google/callback', authController.googleCallback);
router.post('/google/exchange', validate(exchangeCodeSchema), authController.exchangeGoogleCode);
router.post('/refresh', validate(optionalRefreshTokenSchema), authController.refresh);
router.post('/logout', validate(optionalRefreshTokenSchema), authController.logout);
router.get('/me', authenticate, authController.me);
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  usersController.changePassword,
);

export default router;
