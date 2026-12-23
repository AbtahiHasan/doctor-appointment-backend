import { z } from 'zod';
import { config } from '../../config';

export const userIdParamSchema = z.object({
  id: z.string().min(1, 'id is required'),
});

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z.string().trim().min(1).max(20).nullable().optional(),
    avatar_url: z.string().trim().url().max(2048).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: 'At least one field is required',
  });

export const changePasswordSchema = z.object({
  current_password: z.string().min(1),
  new_password: z
    .string()
    .min(config.auth.passwordMinLength)
    .max(config.auth.passwordMaxLength),
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
