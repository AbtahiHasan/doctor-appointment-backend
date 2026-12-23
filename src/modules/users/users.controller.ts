import { user_role } from '@prisma/client';
import type { Request, Response } from 'express';
import { config } from '../../config';
import { asyncHandler } from '../../shared/asyncHandler';
import { ApiError } from '../../shared/ApiError';
import { sendSuccess } from '../../shared/ApiResponse';
import { usersService } from './users.service';

export const usersController = {
  list: asyncHandler(async (_req: Request, res: Response) => {
    const users = await usersService.list();
    return sendSuccess(res, users);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    if (req.user!.role !== user_role.ADMIN && req.user!.id !== id) {
      throw ApiError.forbidden('You can only access your own profile');
    }
    const user = await usersService.getById(id);
    return sendSuccess(res, user);
  }),

  updateMe: asyncHandler(async (req: Request, res: Response) => {
    const updated = await usersService.updateMe(req.user!.id, req.body);
    return sendSuccess(res, updated, 200, 'Profile updated');
  }),

  changePassword: asyncHandler(async (req: Request, res: Response) => {
    const updated = await usersService.changePassword(
      req.user!.id,
      req.body,
      req.cookies?.[config.auth.refreshCookieName] as string | undefined,
    );
    return sendSuccess(res, updated, 200, 'Password changed');
  }),
};
