import { appointment_status } from '@prisma/client';
import { z } from 'zod';
import { paginationQueryFields } from '../../shared/pagination';

export const idParamSchema = z.object({
  id: z.string().uuid('Invalid id'),
});

export const createAppointmentSchema = z.object({
  slot_id: z.string().uuid(),
  reason: z.string().trim().max(1000).optional(),
});

export const appointmentSortSchema = z.enum(['date_asc', 'date_desc']);

export const listAppointmentsQuerySchema = z.object({
  status: z.enum(appointment_status).optional(),
  q: z.string().trim().max(100).optional(),
  ...paginationQueryFields,
  sort: appointmentSortSchema.optional(),
});

export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuerySchema>;

export const cancelAppointmentSchema = z.object({
  cancellation_reason: z.string().trim().max(1000).optional(),
});

export const rejectAppointmentSchema = z.object({
  rejection_reason: z.string().trim().min(1).max(1000),
});
