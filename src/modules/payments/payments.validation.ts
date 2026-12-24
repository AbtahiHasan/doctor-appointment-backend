import { z } from 'zod';

export const initiatePaymentSchema = z.object({
  appointment_id: z.string().uuid('Invalid appointment id'),
});

export const callbackPayloadSchema = z
  .object({
    tran_id: z.string().optional(),
    val_id: z.string().optional(),
    status: z.string().optional(),
    amount: z.coerce.number().optional(),
    currency: z.string().optional(),
  })
  .passthrough();

export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type PaymentCallbackPayload = z.infer<typeof callbackPayloadSchema>;
