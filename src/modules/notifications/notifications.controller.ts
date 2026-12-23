import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/asyncHandler';
import { sendSuccess } from '../../shared/ApiResponse';
import { notificationsService } from './notifications.service';

export const notificationsController = {
  listMine: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await notificationsService.listForUser(req.user!.id));
  }),

  markRead: asyncHandler(async (req: Request, res: Response) => {
    const updated = await notificationsService.markRead(req.user!.id, req.params.id as string);
    return sendSuccess(res, updated, 200, 'Notification marked as read');
  }),
};
