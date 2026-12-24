import { appointment_status } from '@prisma/client';
import { z } from 'zod';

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
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  sort: appointmentSortSchema.optional(),
});

export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuerySchema>;

export const cancelAppointmentSchema = z.object({
  cancellation_reason: z.string().trim().max(1000).optional(),
});

export const rejectAppointmentSchema = z.object({
  rejection_reason: z.string().trim().min(1).max(1000),
});
