import { payment_status } from '@prisma/client';
import type { Request, Response } from 'express';
import { config } from '../../config';
import { asyncHandler } from '../../shared/asyncHandler';
import { sendSuccess } from '../../shared/ApiResponse';
import { paymentsService } from './payments.service';
import type { PaymentCallbackPayload } from './payments.validation';

function resultUrl(appointmentId?: string | null, outcome?: string) {
  const params = new URLSearchParams();
  if (appointmentId) params.set('id', appointmentId);
  if (outcome) params.set('payment', outcome);
  return `${config.app.frontendUrl.replace(/\/$/, '')}/dashboard/book/success?${params.toString()}`;
}

async function handleSuccess(req: Request, res: Response) {
  const payload = (req.body ?? {}) as PaymentCallbackPayload;
  const tranId = payload.tran_id;
  if (!tranId) return res.redirect(resultUrl(null, 'failed'));
  const payment = await paymentsService.findByTranId(tranId);
  if (!payment) return res.redirect(resultUrl(null, 'failed'));

  let outcome = 'failed';
  if (payload.val_id) {
    const validation = await paymentsService.validateWithGateway(payload.val_id).catch(() => null);
    if (validation) {
      const settled = await paymentsService.settlePaid(tranId, payload.val_id, validation);
      if (settled.status === payment_status.PAID) outcome = 'paid';
    }
  }
  return res.redirect(resultUrl(payment.appointment_id, outcome));
}

async function handleFailed(req: Request, res: Response) {
  const payload = (req.body ?? {}) as PaymentCallbackPayload;
  if (payload.tran_id) {
    const payment = await paymentsService.failCheckout(payload.tran_id, payment_status.FAILED);
    return res.redirect(resultUrl(payment?.appointment_id, 'failed'));
  }
  return res.redirect(resultUrl(null, 'failed'));
}

async function handleCancel(req: Request, res: Response) {
  const payload = (req.body ?? {}) as PaymentCallbackPayload;
  if (payload.tran_id) {
    const payment = await paymentsService.failCheckout(payload.tran_id, payment_status.CANCELLED);
    return res.redirect(resultUrl(payment?.appointment_id, 'cancelled'));
  }
  return res.redirect(resultUrl(null, 'cancelled'));
}

async function handleIpn(req: Request, res: Response) {
  const payload = (req.body ?? {}) as PaymentCallbackPayload;
  if (payload.tran_id && payload.val_id) {
    const validation = await paymentsService.validateWithGateway(payload.val_id).catch(() => null);
    if (validation) await paymentsService.settlePaid(payload.tran_id, payload.val_id, validation);
  }
  return res.status(200).json({ success: true, message: 'IPN received' });
}

export const paymentsController = {
  initiate: asyncHandler(async (req: Request, res: Response) => {
    const result = await paymentsService.initiate(req.user!.id, req.body.appointment_id as string);
    return sendSuccess(res, result, 201, 'Payment initiated');
  }),
  success: asyncHandler(handleSuccess),
  fail: asyncHandler(handleFailed),
  cancel: asyncHandler(handleCancel),
  ipn: asyncHandler(handleIpn),
};
