import {
  appointment_status,
  payment_status,
  slot_status,
} from '@prisma/client';
import { config } from '../../config';
import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';

function assertConfigured() {
  if (!config.sslcommerz.isConfigured) {
    throw new ApiError(503, 'Payment gateway is not configured');
  }
}

function generateTranId() {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `APT${Date.now().toString(36).toUpperCase()}${rand}`.slice(0, 30);
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const UNPAID_CANCEL_REASON = 'Payment was not completed, so this booking was cancelled and the slot released.';

async function notify(tx: Tx, userId: string, appointmentId: string, title: string, message: string) {
  await tx.notification.create({ data: { user_id: userId, appointment_id: appointmentId, title, message } });
}

function expiryCutoff() {
  return new Date(Date.now() - config.payments.expiryMinutes * 60_000);
}

function appointmentIncludeForPayment() {
  return {
    slot: { include: { doctor_profile: { include: { user: true } } } },
    patient: { include: { user: true } },
  } as const;
}

async function cancelUnpaidAppointment(appointmentId: string, reason = UNPAID_CANCEL_REASON, cutoff?: Date) {
  return prisma.$transaction(async (tx) => {
    const appointment = await tx.appointment.findUnique({
      where: { id: appointmentId },
      include: { slot: { include: { doctor_profile: true } }, patient: true },
    });
    if (!appointment) return null;
    if (appointment.status !== appointment_status.PENDING) return appointment;
    if (cutoff && appointment.created_at >= cutoff) return appointment;

    const paid = await tx.payment.count({
      where: { appointment_id: appointmentId, status: payment_status.PAID },
    });
    if (paid > 0) return appointment;

    // Conditional update guards against a settlement racing this cancellation.
    const cancelled = await tx.appointment.updateMany({
      where: { id: appointmentId, status: appointment_status.PENDING },
      data: { status: appointment_status.CANCELLED, cancellation_reason: reason },
    });
    if (cancelled.count === 0) return appointment;

    await tx.appointmentSlot.update({
      where: { id: appointment.slot_id },
      data: { status: slot_status.AVAILABLE },
    });
    await tx.payment.updateMany({
      where: { appointment_id: appointmentId, status: payment_status.PENDING },
      data: { status: payment_status.CANCELLED },
    });
    await notify(tx, appointment.patient.user_id, appointmentId, 'Booking cancelled', reason);
    await notify(
      tx,
      appointment.slot.doctor_profile.user_id,
      appointmentId,
      'Booking cancelled',
      'The patient did not complete payment, so the slot was released.',
    );
    return appointment;
  });
}

export const paymentsService = {
  async initiate(patientUserId: string, appointmentId: string) {
    assertConfigured();
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: appointmentIncludeForPayment(),
    });
    if (!appointment) throw ApiError.notFound('Appointment not found');
    if (appointment.patient.user_id !== patientUserId) {
      throw ApiError.forbidden('You can only pay for your own appointments');
    }
    if (appointment.status !== appointment_status.PENDING) {
      throw ApiError.conflict(`Appointment cannot be paid in status ${appointment.status}`);
    }
    if (!appointment.consultation_fee || Number(appointment.consultation_fee) <= 0) {
      throw ApiError.badRequest('This appointment has no consultation fee to pay');
    }
    if (appointment.created_at < expiryCutoff()) {
      await cancelUnpaidAppointment(appointmentId);
      throw ApiError.conflict('This booking expired because payment was not completed. Please book again.');
    }

    const existingPaid = await prisma.payment.findFirst({
      where: { appointment_id: appointmentId, status: payment_status.PAID },
    });
    if (existingPaid) throw ApiError.conflict('This appointment is already paid');

    // Cancel any stale pending attempts so only one checkout is live.
    await prisma.payment.updateMany({
      where: { appointment_id: appointmentId, status: payment_status.PENDING },
      data: { status: payment_status.CANCELLED },
    });

    const transactionId = generateTranId();
    const amount = Number(appointment.consultation_fee).toFixed(2);
    const payment = await prisma.payment.create({
      data: {
        appointment_id: appointmentId,
        patient_id: appointment.patient_id,
        transaction_id: transactionId,
        amount: appointment.consultation_fee,
        currency: 'BDT',
        status: payment_status.PENDING,
      },
    });

    const base = config.backendUrl.replace(/\/$/, '');
    const form = new URLSearchParams({
      store_id: config.sslcommerz.storeId!,
      store_passwd: config.sslcommerz.storePassword!,
      total_amount: amount,
      currency: 'BDT',
      tran_id: transactionId,
      success_url: `${base}/api/payments/success`,
      fail_url: `${base}/api/payments/fail`,
      cancel_url: `${base}/api/payments/cancel`,
      ipn_url: `${base}/api/payments/ipn`,
      cus_name: appointment.patient.user.name,
      cus_email: appointment.patient.user.email,
      cus_add1: appointment.patient.address ?? 'Dhaka',
      cus_city: 'Dhaka',
      cus_country: 'Bangladesh',
      cus_phone: appointment.patient.user.phone ?? '01700000000',
      shipping_method: 'NO',
      product_name: `Doctor appointment - ${appointment.slot.doctor_profile.user.name}`,
      product_category: 'Healthcare',
      product_profile: 'general',
    });

    let gateway: { GatewayPageURL?: string; failedreason?: string; status?: string } ;
    try {
      const res = await fetch(config.sslcommerz.gatewayUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      gateway = (await res.json().catch(() => ({}))) as typeof gateway;
    } catch {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: payment_status.FAILED } });
      throw ApiError.internal('Could not reach the payment gateway. Please try again.');
    }

    if (!gateway.GatewayPageURL) {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: payment_status.FAILED } });
      throw ApiError.internal(gateway.failedreason ?? 'Payment gateway rejected the request');
    }

    return { gateway_url: gateway.GatewayPageURL, tran_id: transactionId, payment_id: payment.id };
  },

  async validateWithGateway(valId: string) {
    assertConfigured();
    const qs = new URLSearchParams({
      val_id: valId,
      store_id: config.sslcommerz.storeId!,
      store_passwd: config.sslcommerz.storePassword!,
      v: '1',
      format: 'json',
    });
    const res = await fetch(`${config.sslcommerz.validationUrl}?${qs.toString()}`);
    return (await res.json().catch(() => null)) as Record<string, string> | null;
  },

  /** Settles a payment after gateway validation. Idempotent: only PENDING payments settle. */
  async settlePaid(tranId: string, valId: string, validation: Record<string, string>) {
    return prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { transaction_id: tranId },
        include: { appointment: { include: appointmentIncludeForPayment() } },
      });
      if (!payment) throw ApiError.notFound('Payment not found');
      if (payment.status === payment_status.PAID) return payment;

      const status = String(validation.status ?? '').toUpperCase();
      const amountOk = Math.abs(Number(validation.amount) - Number(payment.amount)) < 0.01;
      const currencyOk = String(validation.currency ?? 'BDT').toUpperCase() === 'BDT';
      const tranOk = String(validation.tran_id ?? tranId) === tranId;
      if (!['VALID', 'VALIDATED'].includes(status) || !amountOk || !currencyOk || !tranOk) {
        return payment;
      }

      const wasPending = payment.status === payment_status.PENDING;
      const paid = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: payment_status.PAID,
          validation_id: valId,
          bank_transaction_id: validation.bank_tran_id ?? null,
          card_type: validation.card_type ?? null,
          paid_at: new Date(),
        },
      });

      if (wasPending && payment.appointment.status === appointment_status.PENDING) {
        await tx.appointment.update({
          where: { id: payment.appointment_id },
          data: { status: appointment_status.CONFIRMED },
        });
        await notify(tx, payment.appointment.patient.user_id, payment.appointment_id, 'Payment received', 'Your payment was successful and your appointment is confirmed.');
        await notify(tx, payment.appointment.slot.doctor_profile.user_id, payment.appointment_id, 'Appointment paid', 'A patient paid for this appointment. It is now confirmed.');
      } else {
        // Money was captured, but this booking is no longer active (cancelled,
        // expired, or the checkout attempt was already superseded): refund it.
        const existingRefund = await tx.refund.findFirst({ where: { payment_id: paid.id } });
        if (!existingRefund) {
          await tx.refund.create({
            data: {
              payment_id: paid.id,
              amount: paid.amount,
              reason: 'Payment completed after the appointment was cancelled',
              status: 'PENDING',
            },
          });
        }
        await notify(tx, payment.appointment.patient.user_id, payment.appointment_id, 'Refund requested', 'Your payment was received but this booking is no longer active. A refund has been queued.');
      }
      return paid;
    });
  },

  async failCheckout(tranId: string, status: typeof payment_status.FAILED | typeof payment_status.CANCELLED) {
    const payment = await prisma.payment.findUnique({ where: { transaction_id: tranId } });
    if (!payment) return null;

    const updated =
      payment.status === payment_status.PENDING
        ? await prisma.payment.update({ where: { id: payment.id }, data: { status } })
        : payment;

    if (updated.status !== payment_status.PAID) {
      await cancelUnpaidAppointment(payment.appointment_id);
    }
    return updated;
  },

  /** Cancels unpaid appointments past the payment window and frees their slots. */
  async expireStale() {
    const cutoff = expiryCutoff();
    const stale = await prisma.appointment.findMany({
      where: {
        status: appointment_status.PENDING,
        created_at: { lt: cutoff },
        payments: { none: { status: payment_status.PAID } },
      },
      select: { id: true },
      orderBy: { created_at: 'asc' },
      take: 50,
    });
    for (const { id } of stale) {
      await cancelUnpaidAppointment(id, UNPAID_CANCEL_REASON, cutoff);
    }
    return stale.length;
  },

  cancelUnpaidAppointment,

  async findByTranId(tranId: string) {
    return prisma.payment.findUnique({ where: { transaction_id: tranId } });
  },
};
