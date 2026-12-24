import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import { asyncHandler } from '../../shared/asyncHandler';
import { sendPaginated, sendSuccess } from '../../shared/ApiResponse';
import { adminService } from './admin.service';
import type {
  ListAppointmentsQuery,
  ListDoctorsQuery,
  ListPatientsQuery,
  ListPaymentsQuery,
  ListUsersQuery,
  UpdateDoctorInput,
  UpdateUserInput,
} from './admin.validation';

export const adminController = {
  stats: asyncHandler(async (_req: Request, res: Response) => {
    return sendSuccess(res, await adminService.stats());
  }),

  listDoctors: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminService.listDoctors(
      req.query as unknown as ListDoctorsQuery,
    );
    return sendPaginated(res, result);
  }),

  updateDoctorApproval: asyncHandler(async (req: Request, res: Response) => {
    const doctor = await adminService.updateDoctorApproval(
      req.params.id as string,
      req.body.is_approved as boolean,
    );
    return sendSuccess(
      res,
      doctor,
      httpStatus.OK,
      doctor.is_approved ? 'Doctor approved' : 'Doctor approval revoked',
    );
  }),

  updateDoctor: asyncHandler(async (req: Request, res: Response) => {
    const doctor = await adminService.updateDoctor(
      req.params.id as string,
      req.body as UpdateDoctorInput,
    );
    return sendSuccess(res, doctor, httpStatus.OK, 'Doctor updated');
  }),

  listAppointments: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminService.listAppointments(
      req.query as unknown as ListAppointmentsQuery,
    );
    return sendPaginated(res, result);
  }),

  getAppointment: asyncHandler(async (req: Request, res: Response) => {
    return sendSuccess(res, await adminService.getAppointment(req.params.id as string));
  }),

  deleteAppointment: asyncHandler(async (req: Request, res: Response) => {
    await adminService.deleteAppointment(req.params.id as string);
    return sendSuccess(res, null, httpStatus.OK, 'Appointment deleted');
  }),

  listPayments: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminService.listPayments(
      req.query as unknown as ListPaymentsQuery,
    );
    return sendPaginated(res, result);
  }),

  listPatients: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminService.listPatients(
      req.query as unknown as ListPatientsQuery,
    );
    return sendPaginated(res, result);
  }),

  listUsers: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminService.listUsers(
      req.query as unknown as ListUsersQuery,
    );
    return sendPaginated(res, result);
  }),

  updateUser: asyncHandler(async (req: Request, res: Response) => {
    const user = await adminService.updateUser(
      req.user!.id,
      req.params.id as string,
      req.body as UpdateUserInput,
    );
    return sendSuccess(res, user, httpStatus.OK, 'User updated');
  }),
};
