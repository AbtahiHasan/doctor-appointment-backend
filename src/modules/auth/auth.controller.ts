import { user_role } from '@prisma/client';
import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import { config } from '../../config';
import { ApiError } from '../../shared/ApiError';
import { sendSuccess } from '../../shared/ApiResponse';
import { asyncHandler } from '../../shared/asyncHandler';
import { getGoogleAuthUrl } from './auth.google';
import { authService } from './auth.service';
import { clearAuthCookies, issueTokens } from './auth.tokens';
import type { LoginInput, RegisterInput } from './auth.validation';

export const authController = {
  register: asyncHandler(async (req: Request, res: Response) => {
    const user = await authService.register(req.body as RegisterInput);
    await issueTokens(res, user);
    return sendSuccess(res, user, httpStatus.CREATED, 'Registered successfully');
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const { user, authUser } = await authService.login(req.body as LoginInput);
    await issueTokens(res, authUser);
    return sendSuccess(res, user);
  }),

  google: (req: Request, res: Response) => {
    // Carry the intended post-login path through the OAuth round-trip. Only
    // same-origin absolute paths are allowed to prevent open redirects.
    const next = typeof req.query.next === 'string' ? req.query.next : '';
    const state =
      next.startsWith('/') && !next.startsWith('//') ? next : undefined;
    res.redirect(getGoogleAuthUrl(state));
  },

  googleCallback: asyncHandler(async (req: Request, res: Response) => {
    try {
      const code = req.query.code;
      if (typeof code !== 'string' || !code) {
        throw ApiError.badRequest('Missing authorization code');
      }
      const { authUser } = await authService.handleGoogleCallback(code);
      await issueTokens(res, authUser);
      const roleHomePaths: Record<user_role, string> = {
        [user_role.PATIENT]: '/dashboard',
        [user_role.DOCTOR]: '/doctor',
        [user_role.ADMIN]: '/admin',
      };
      const frontendUrl = config.app.frontendUrl.replace(/\/$/, '');
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const next =
        state.startsWith('/') && !state.startsWith('//') ? state : undefined;
      res.redirect(
        `${frontendUrl}${next && next.startsWith(roleHomePaths[authUser.role]) ? next : roleHomePaths[authUser.role]}`,
      );
    } catch (err) {
      console.error('Google callback failed:', err);
      res.redirect(`${config.app.frontendUrl}/login?error=google_auth_failed`);
    }
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    const user = await authService.rotateRefreshToken(
      res,
      req.cookies?.[config.auth.refreshCookieName] as string | undefined,
    );
    return sendSuccess(res, user);
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    await authService.logout(
      req.cookies?.[config.auth.refreshCookieName] as string | undefined,
    );
    clearAuthCookies(res);
    res.status(httpStatus.NO_CONTENT).end();
  }),

  me: asyncHandler(async (req: Request, res: Response) => {
    const user = await authService.getProfile(req.user!.id);
    return sendSuccess(res, user);
  }),
};
