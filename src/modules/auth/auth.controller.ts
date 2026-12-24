import { user_role } from '@prisma/client';
import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import { config } from '../../config';
import { ApiError } from '../../shared/ApiError';
import { sendSuccess } from '../../shared/ApiResponse';
import { asyncHandler } from '../../shared/asyncHandler';
import { consumeOAuthCode, createOAuthCode } from './auth.codes';
import { getGoogleAuthUrl } from './auth.google';
import { authService } from './auth.service';
import { clearAuthCookies, createTokens } from './auth.tokens';
import type {
  ExchangeCodeInput,
  LoginInput,
  RefreshTokenInput,
  RegisterInput,
} from './auth.validation';

const roleHomePaths: Record<user_role, string> = {
  [user_role.PATIENT]: '/dashboard',
  [user_role.DOCTOR]: '/doctor',
  [user_role.ADMIN]: '/admin',
};

export const authController = {
  register: asyncHandler(async (req: Request, res: Response) => {
    const user = await authService.register(req.body as RegisterInput);
    const tokens = await createTokens(user);
    return sendSuccess(
      res,
      { user, tokens },
      httpStatus.CREATED,
      'Registered successfully',
    );
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const { user, authUser } = await authService.login(req.body as LoginInput);
    const tokens = await createTokens(authUser);
    return sendSuccess(res, { user, tokens });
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
      const oneTimeCode = await createOAuthCode(authUser.id);

      const frontendUrl = config.app.frontendUrl.replace(/\/$/, '');
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const next =
        state.startsWith('/') && !state.startsWith('//') ? state : undefined;

      const params = new URLSearchParams({ code: oneTimeCode });
      if (next && next.startsWith(roleHomePaths[authUser.role])) {
        params.set('next', next);
      }
      res.redirect(`${frontendUrl}/auth/google/callback?${params.toString()}`);
    } catch (err) {
      console.error('Google callback failed:', err);
      res.redirect(`${config.app.frontendUrl}/login?error=google_auth_failed`);
    }
  }),

  exchangeGoogleCode: asyncHandler(async (req: Request, res: Response) => {
    const { code } = req.body as ExchangeCodeInput;
    const user = await consumeOAuthCode(code);
    const tokens = await createTokens(user);
    return sendSuccess(res, { user, tokens });
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    const bodyToken = (req.body as Partial<RefreshTokenInput> | undefined)?.refreshToken;
    const cookieToken = req.cookies?.[config.auth.refreshCookieName] as string | undefined;
    const { user, tokens } = await authService.rotateRefreshToken(bodyToken ?? cookieToken);
    return sendSuccess(res, { user, tokens });
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    const bodyToken = (req.body as Partial<RefreshTokenInput> | undefined)?.refreshToken;
    const cookieToken = req.cookies?.[config.auth.refreshCookieName] as string | undefined;
    await authService.logout(bodyToken ?? cookieToken);
    clearAuthCookies(res);
    res.status(httpStatus.NO_CONTENT).end();
  }),

  me: asyncHandler(async (req: Request, res: Response) => {
    const user = await authService.getProfile(req.user!.id);
    return sendSuccess(res, user);
  }),
};
