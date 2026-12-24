import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/asyncHandler';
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
    const updated = await appointmentsService.cancel(
      req.params.id as string,
      req.user!.id,
      req.body?.cancellation_reason,
    );
    return sendSuccess(res, updated, httpStatus.OK, 'Appointment cancelled');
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
