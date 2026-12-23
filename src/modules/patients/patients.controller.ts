import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/asyncHandler';
import { sendSuccess } from '../../shared/ApiResponse';
import { patientsService } from './patients.service';

export const patientsController = {
  getMyProfile: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await patientsService.getMyProfile(req.user!.id));
  }),

  updateMyProfile: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await patientsService.updateMyProfile(req.user!.id, req.body));
  }),
};
