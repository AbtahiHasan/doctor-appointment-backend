import { payment_status, type Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/**
 * Queues a refund for a settled payment. Idempotent: a payment can only have
 * one refund row, so repeated calls return the existing record.
 */
export async function queueRefund(tx: Tx, paymentId: string, reason: string) {
  const payment = await tx.payment.findUnique({
    where: { id: paymentId },
    select: { id: true, amount: true, status: true },
  });
  if (!payment || payment.status !== payment_status.PAID) return null;

  const existing = await tx.refund.findFirst({ where: { payment_id: payment.id } });
  if (existing) return existing;

  return tx.refund.create({
    data: {
      payment_id: payment.id,
      amount: payment.amount,
      reason,
      status: 'PENDING',
    },
  });
}

/** Queues a refund for the latest paid attempt on an appointment, if any. */
export async function queueRefundForAppointment(
  tx: Tx,
  appointmentId: string,
  reason: string,
) {
  const paid = await tx.payment.findFirst({
    where: { appointment_id: appointmentId, status: payment_status.PAID },
    select: { id: true },
    orderBy: { created_at: 'desc' },
  });
  if (!paid) return null;
  return queueRefund(tx, paid.id, reason);
}
