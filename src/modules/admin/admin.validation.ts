import { appointment_status, payment_status, user_role } from '@prisma/client';
import { z } from 'zod';
import { config } from '../../config';
import { paginationQueryFields } from '../../shared/pagination';

export const idParamSchema = z.object({
  id: z.string().uuid('Invalid id'),
});

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

// Query values arrive as strings; z.coerce.boolean() would treat "false" as true.
const booleanQuery = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

export const listDoctorsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  is_approved: booleanQuery.optional(),
  specialization_id: z.string().uuid().optional(),
  ...paginationQueryFields,
  sort: z
    .enum(['newest', 'oldest', 'name_asc', 'fee_desc'])
    .default('newest'),
});

export const listAppointmentsQuerySchema = z.object({
  status: z.enum(appointment_status).optional(),
  q: z.string().trim().max(100).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  ...paginationQueryFields,
  sort: z.enum(['date_asc', 'date_desc', 'created_desc']).default('date_desc'),
});

export const listPatientsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  ...paginationQueryFields,
});

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.enum(user_role).optional(),
  is_active: booleanQuery.optional(),
  ...paginationQueryFields,
});

export const listPaymentsQuerySchema = z.object({
  status: z.enum(payment_status).optional(),
  q: z.string().trim().max(100).optional(),
  from: dateString.optional(),
  to: dateString.optional(),
  ...paginationQueryFields,
  sort: z
    .enum(['newest', 'oldest', 'amount_desc', 'amount_asc'])
    .default('newest'),
});

export const updateDoctorApprovalSchema = z.object({
  is_approved: z.boolean(),
});

export const updateDoctorSchema = z.object({
  specialization_id: z.string().uuid().optional(),
  medical_license_number: z.string().trim().min(1).max(100).optional(),
  qualification: z.string().trim().max(255).optional(),
  experience_years: z.coerce.number().int().min(0).max(80).optional(),
  bio: z.string().trim().max(5000).optional(),
  consultation_fee: z.coerce.number().positive().optional(),
});

// Empty strings are treated as "no value" so number inputs can be cleared.
const optionalNumber = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess(
    (value) =>
      value === '' || value === null || value === undefined ? undefined : value,
    schema.optional(),
  );

export const updateUserSchema = z
  .object({
    // Account details
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().toLowerCase().email().max(255).optional(),
    phone: z.string().trim().min(1).max(20).nullable().optional(),
    password: z
      .string()
      .min(config.auth.passwordMinLength)
      .max(config.auth.passwordMaxLength)
      .optional(),
    // Access
    role: z.enum(user_role).optional(),
    is_active: z.boolean().optional(),
    // Patient profile
    date_of_birth: dateString.nullable().optional(),
    address: z.string().trim().max(1000).nullable().optional(),
    // Doctor profile
    specialization_id: z.string().uuid().optional(),
    medical_license_number: z.string().trim().min(1).max(100).optional(),
    qualification: z.string().trim().max(255).nullable().optional(),
    experience_years: optionalNumber(z.coerce.number().int().min(0).max(80)),
    bio: z.string().trim().max(5000).nullable().optional(),
    consultation_fee: optionalNumber(z.coerce.number().positive()),
    is_approved: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  });

export type ListDoctorsQuery = z.infer<typeof listDoctorsQuerySchema>;
export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuerySchema>;
export type ListPatientsQuery = z.infer<typeof listPatientsQuerySchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
export type UpdateDoctorApprovalInput = z.infer<typeof updateDoctorApprovalSchema>;
export type UpdateDoctorInput = z.infer<typeof updateDoctorSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
