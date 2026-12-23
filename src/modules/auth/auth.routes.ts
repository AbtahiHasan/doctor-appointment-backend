import { Router } from 'express';
import { authenticate } from '../../shared/authenticate';
import { validate } from '../../shared/validate';
import { usersController } from '../users/users.controller';
import { changePasswordSchema } from '../users/users.validation';
import { authController } from './auth.controller';
import { loginSchema, registerSchema } from './auth.validation';

const router = Router();

router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);
router.get('/google', authController.google);
router.get('/google/callback', authController.googleCallback);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.get('/me', authenticate, authController.me);
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  usersController.changePassword,
);

export default router;
