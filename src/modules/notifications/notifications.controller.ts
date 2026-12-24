import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/asyncHandler';
import { sendSuccess } from '../../shared/ApiResponse';
import { notificationsService } from './notifications.service';

export const notificationsController = {
  listMine: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await notificationsService.listForUser(req.user!.id));
  }),

  unreadCount: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await notificationsService.unreadCount(req.user!.id));
  }),

  markAllRead: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(
      res,
      await notificationsService.markAllRead(req.user!.id),
      200,
      'Notifications marked as read',
    );
  }),

  markRead: asyncHandler(async (req: Request, res: Response) => {
    const updated = await notificationsService.markRead(req.user!.id, req.params.id as string);
    return sendSuccess(res, updated, 200, 'Notification marked as read');
  }),
};
