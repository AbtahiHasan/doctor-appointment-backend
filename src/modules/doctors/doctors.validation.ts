import { z } from 'zod';
import { paginationQueryFields } from '../../shared/pagination';

export const idParamSchema = z.object({
  id: z.string().uuid('Invalid id'),
});

const timeString = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Time must be HH:MM');

export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const createDoctorSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(128),
  specialization_id: z.string().uuid(),
  medical_license_number: z.string().trim().min(1).max(100),
  qualification: z.string().trim().max(255).optional(),
  experience_years: z.coerce
    .number({ error: 'Experience must be a whole number' })
    .int()
    .min(0)
    .max(80)
    .optional(),
  bio: z.string().trim().max(5000).optional(),
  consultation_fee: z.coerce
    .number({ error: 'Consultation fee must be a number' })
    .positive()
    .optional(),
  is_approved: z.boolean().optional(),
});

export const updateMyProfileSchema = z.object({
  specialization_id: z.string().uuid().optional(),
  qualification: z.string().trim().max(255).optional(),
  experience_years: z.coerce
    .number({ error: 'Experience must be a whole number' })
    .int()
    .min(0)
    .max(80)
    .optional(),
  bio: z.string().trim().max(5000).optional(),
  consultation_fee: z.coerce
    .number({ error: 'Consultation fee must be a number' })
    .positive()
    .optional(),
});

export const doctorSortSchema = z.enum([
  'newest',
  'name_asc',
  'fee_asc',
  'fee_desc',
  'experience_desc',
]);

export const listDoctorsQuerySchema = z.object({
  specialization_id: z.string().uuid().optional(),
  q: z.string().trim().max(100).optional(),
  ...paginationQueryFields,
  sort: doctorSortSchema.default('newest'),
});

export type ListDoctorsQuery = z.infer<typeof listDoctorsQuerySchema>;
export type DoctorSort = z.infer<typeof doctorSortSchema>;

export const createAvailabilitySchema = z.object({
  day_of_week: z.coerce
    .number({ error: 'Day of week is required' })
    .int()
    .min(0)
    .max(6),
  start_time: timeString,
  end_time: timeString,
  slot_duration_minutes: z.coerce
    .number({ error: 'Slot duration must be a number' })
    .int()
    .positive()
    .max(240)
    .optional(),
  is_active: z.boolean().optional(),
});

export const generateSlotsSchema = z
  .object({
    start_date: dateString,
    end_date: dateString,
  })
  .refine((v) => v.end_date >= v.start_date, {
    message: 'end_date must be on or after start_date',
    path: ['end_date'],
  });

export const listSlotsQuerySchema = z.object({
  date: dateString,
});

export type CreateDoctorInput = z.infer<typeof createDoctorSchema>;
export type UpdateMyProfileInput = z.infer<typeof updateMyProfileSchema>;
export type CreateAvailabilityInput = z.infer<typeof createAvailabilitySchema>;
export type GenerateSlotsInput = z.infer<typeof generateSlotsSchema>;
