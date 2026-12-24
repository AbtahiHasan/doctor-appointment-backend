import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/asyncHandler';
import { sendSuccess } from '../../shared/ApiResponse';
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
    const { items, total, page, limit } = await publicService.listDoctors(
      req.query as unknown as ListPublicDoctorsQuery,
    );
    return sendSuccess(res, items, httpStatus.OK, 'OK', {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  }),

  getDoctorById: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await publicService.getDoctorById(req.params.id as string));
  }),
};
