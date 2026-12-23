import { z } from 'zod';

export const updatePatientProfileSchema = z.object({
  date_of_birth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .transform((v) => new Date(`${v}T00:00:00.000Z`))
    .optional(),
  address: z.string().trim().max(1000).optional(),
});
