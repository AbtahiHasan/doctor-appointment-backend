import { z } from 'zod';
import { config } from '../../config';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  password: z
    .string()
    .min(config.auth.passwordMinLength)
    .max(config.auth.passwordMaxLength),
  phone: z.string().trim().min(1).max(20).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(1),
});

export const exchangeCodeSchema = z.object({
  code: z.string().trim().min(1),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type ExchangeCodeInput = z.infer<typeof exchangeCodeSchema>;
