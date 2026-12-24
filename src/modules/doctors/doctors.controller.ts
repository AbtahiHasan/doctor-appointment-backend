import { user_role } from '@prisma/client';
import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import { ApiError } from '../../shared/ApiError';
import { asyncHandler } from '../../shared/asyncHandler';
import { sendPaginated, sendSuccess } from '../../shared/ApiResponse';
import { doctorsService } from './doctors.service';
import type { ListDoctorsQuery } from './doctors.validation';

export const doctorsController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const created = await doctorsService.createDoctor(req.body);
    return sendSuccess(res, created, httpStatus.CREATED, 'Doctor created');
  }),

  list: asyncHandler(async (req: Request, res: Response) => {
    const result = await doctorsService.listDoctors(req.query as unknown as ListDoctorsQuery);
    return sendPaginated(res, result);
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await doctorsService.getById(req.params.id as string));
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await doctorsService.removeDoctor(req.params.id as string);
    return sendSuccess(res, null, httpStatus.OK, 'Doctor deleted');
  }),

  getMyProfile: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await doctorsService.getProfileByUserId(req.user!.id));
  }),

  updateMyProfile: asyncHandler(async (req: Request, res: Response) => {
    const updated = await doctorsService.updateMyProfile(req.user!.id, req.body);
    return sendSuccess(res, updated, httpStatus.OK, 'Profile updated');
  }),

  createAvailability: asyncHandler(async (req: Request, res: Response) => {
    const created = await doctorsService.createAvailability(req.user!.id, req.body);
    return sendSuccess(res, created, httpStatus.CREATED, 'Availability created');
  }),

  listMyAvailability: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await doctorsService.listMyAvailability(req.user!.id));
  }),

  deleteAvailability: asyncHandler(async (req: Request, res: Response) => {
    await doctorsService.deleteAvailability(req.user!.id, req.params.id as string);
    res.status(httpStatus.NO_CONTENT).end();
  }),

  generateSlots: asyncHandler(async (req: Request, res: Response) => {
    const doctorId = req.params.id as string;
    if (req.user!.role !== user_role.ADMIN) {
      const own = await doctorsService.getProfileByUserId(req.user!.id);
      if (own.id !== doctorId) throw ApiError.forbidden('You can only generate slots for yourself');
    }
    const result = await doctorsService.generateSlots(doctorId, req.body);
    return sendSuccess(res, result, httpStatus.CREATED, 'Slots generated');
  }),

  listSlots: asyncHandler(async (req: Request, res: Response) => {
    const { date } = req.query as { date: string };
    return sendSuccess(res, await doctorsService.listSlots(req.params.id as string, date));
  }),
};
