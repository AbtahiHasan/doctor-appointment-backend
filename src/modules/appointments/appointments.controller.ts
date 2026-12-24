import httpStatus from 'http-status';
import { user_role } from '@prisma/client';
import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/asyncHandler';
import { ApiError } from '../../shared/ApiError';
import { sendPaginated, sendSuccess } from '../../shared/ApiResponse';
import { appointmentsService } from './appointments.service';
import type { ListAppointmentsQuery } from './appointments.validation';

export const appointmentsController = {
  book: asyncHandler(async (req: Request, res: Response) => {
    const created = await appointmentsService.book(req.user!.id, req.body);
    return sendSuccess(res, created, httpStatus.CREATED, 'Appointment booked');
  }),

  listMine: asyncHandler(async (req: Request, res: Response) => {
    const result = await appointmentsService.listForPatient(
      req.user!.id,
      req.query as unknown as ListAppointmentsQuery,
    );
    return sendPaginated(res, result);
  }),

  getMine: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(
      res,
      await appointmentsService.getMine(req.params.id as string, req.user!.id),
    );
  }),

  listForDoctor: asyncHandler(async (req: Request, res: Response) => {
    const result = await appointmentsService.listForDoctor(
      req.user!.id,
      req.query as unknown as ListAppointmentsQuery,
    );
    return sendPaginated(res, result);
  }),

  cancel: asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const userId = req.user!.id;
    const reason = req.body?.cancellation_reason;

    if (req.user!.role === user_role.DOCTOR) {
      const updated = await appointmentsService.doctorAction(
        id,
        userId,
        'cancel',
        reason,
      );
      return sendSuccess(res, updated, httpStatus.OK, 'Appointment cancelled');
    }

    if (req.user!.role !== user_role.PATIENT) {
      throw ApiError.forbidden('You cannot cancel this appointment');
    }

    const updated = await appointmentsService.cancel(id, userId, reason);
    return sendSuccess(res, updated, httpStatus.OK, 'Appointment cancelled');
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await appointmentsService.remove(req.params.id as string, req.user!.id);
    return sendSuccess(res, null, httpStatus.OK, 'Appointment deleted');
  }),

  confirm: asyncHandler(async (req: Request, res: Response) => {
    const updated = await appointmentsService.doctorAction(
      req.params.id as string,
      req.user!.id,
      'confirm',
    );
    return sendSuccess(res, updated, httpStatus.OK, 'Appointment confirmed');
  }),

  reject: asyncHandler(async (req: Request, res: Response) => {
    const updated = await appointmentsService.doctorAction(
      req.params.id as string,
      req.user!.id,
      'reject',
      req.body.rejection_reason,
    );
    return sendSuccess(res, updated, httpStatus.OK, 'Appointment rejected');
  }),

  complete: asyncHandler(async (req: Request, res: Response) => {
    const updated = await appointmentsService.doctorAction(
      req.params.id as string,
      req.user!.id,
      'complete',
    );
    return sendSuccess(res, updated, httpStatus.OK, 'Appointment completed');
  }),
};
