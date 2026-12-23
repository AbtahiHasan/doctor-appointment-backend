import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/asyncHandler';
import { sendSuccess } from '../../shared/ApiResponse';
import { specializationsService } from './specializations.service';

export const specializationsController = {
  list: asyncHandler(async (_req: Request, res: Response) => {
    return sendSuccess(res, await specializationsService.list());
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await specializationsService.getById(req.params.id as string));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const created = await specializationsService.create(req.body);
    return sendSuccess(res, created, httpStatus.CREATED, 'Specialization created');
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const updated = await specializationsService.update(req.params.id as string, req.body);
    return sendSuccess(res, updated, httpStatus.OK, 'Specialization updated');
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await specializationsService.remove(req.params.id as string);
    res.status(httpStatus.NO_CONTENT).end();
  }),
};
