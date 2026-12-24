import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/asyncHandler';
import { sendPaginated, sendSuccess } from '../../shared/ApiResponse';
import { publicService } from './public.service';
import type { ListPublicDoctorsQuery } from './public.validation';

export const publicController = {
  stats: asyncHandler(async (_req: Request, res: Response) => {
    return sendSuccess(res, await publicService.stats());
  }),

  listSpecializations: asyncHandler(async (_req: Request, res: Response) => {
    return sendSuccess(res, await publicService.listSpecializations());
  }),

  listDoctors: asyncHandler(async (req: Request, res: Response) => {
    const result = await publicService.listDoctors(
      req.query as unknown as ListPublicDoctorsQuery,
    );
    return sendPaginated(res, result);
  }),

  getDoctorById: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await publicService.getDoctorById(req.params.id as string));
  }),
};
