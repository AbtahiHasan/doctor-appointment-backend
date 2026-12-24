import { z } from 'zod';

export const publicIdParamSchema = z.object({
  id: z.string().uuid('Invalid id'),
});

export const publicDoctorSortSchema = z.enum([
  'newest',
  'name_asc',
  'fee_asc',
  'fee_desc',
  'experience_desc',
]);

export const listPublicDoctorsQuerySchema = z.object({
  specialization_id: z.string().uuid().optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(9),
  sort: publicDoctorSortSchema.default('newest'),
});

export type ListPublicDoctorsQuery = z.infer<typeof listPublicDoctorsQuerySchema>;
