import {
  appointment_status,
  payment_status,
  slot_status,
  type appointment_status as AppointmentStatus,
  type Prisma,
} from '@prisma/client';
import { prisma } from '../../prisma/client';
import type { ListAppointmentsQuery } from './appointments.validation';
import { ApiError } from '../../shared/ApiError';
import { getPaginationArgs } from '../../shared/pagination';
import { queueRefundForAppointment } from '../../shared/refunds';

const appointmentInclude = {
  slot: {
    include: {
      doctor_profile: {
        include: {
          user: { select: { id: true, name: true, email: true, avatar_url: true } },
          specialization: true,
        },
      },
    },
  },
  patient: {
    include: {
      user: { select: { id: true, name: true, email: true, avatar_url: true } },
    },
  },
  payments: {
    orderBy: { created_at: 'desc' },
    take: 1,
    select: { id: true, status: true, amount: true, currency: true, transaction_id: true, paid_at: true },
  },
} satisfies Prisma.AppointmentInclude;

type Tx = Prisma.TransactionClient;

async function notify(
  tx: Tx,
  userId: string,
  appointmentId: string,
  title: string,
  message: string,
) {
  await tx.notification.create({
    data: { user_id: userId, appointment_id: appointmentId, title, message },
  });
}

async function getOrCreatePatientProfile(tx: Tx, userId: string) {
  const existing = await tx.patientProfile.findUnique({ where: { user_id: userId } });
  if (existing) return existing;
  return tx.patientProfile.create({ data: { user_id: userId } });
}

async function transition(
  appointmentId: string,
  from: AppointmentStatus[],
  apply: (tx: Tx, appt: Awaited<ReturnType<typeof findAppointment>>) => Promise<unknown>,
) {
  return prisma.$transaction(async (tx) => {
    const appt = await findAppointment(tx, appointmentId);
    if (!from.includes(appt.status)) {
      throw ApiError.conflict(
        `Appointment cannot be changed from status ${appt.status}`,
      );
    }
    await apply(tx, appt);
    return tx.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      include: appointmentInclude,
    });
  });
}

async function findAppointment(tx: Tx, id: string) {
  const appt = await tx.appointment.findUnique({
    where: { id },
    include: {
      slot: { include: { doctor_profile: { include: { user: true } } } },
      patient: { include: { user: true } },
    },
  });
  if (!appt) throw ApiError.notFound('Appointment not found');
  return appt;
}

export const appointmentsService = {
  async book(patientUserId: string, input: { slot_id: string; reason?: string }) {
    return prisma.$transaction(async (tx) => {
      const patientProfile = await getOrCreatePatientProfile(tx, patientUserId);
      const slot = await tx.appointmentSlot.findUnique({
        where: { id: input.slot_id },
        include: { doctor_profile: true },
      });
      if (!slot) throw ApiError.notFound('Slot not found');
      if (slot.status !== slot_status.AVAILABLE) {
        throw ApiError.conflict('This slot is no longer available');
      }

      // Claim the slot atomically: if another request booked it between the
      // read above and here, this update matches zero rows and we abort.
      const claimed = await tx.appointmentSlot.updateMany({
        where: { id: slot.id, status: slot_status.AVAILABLE },
        data: { status: slot_status.BOOKED },
      });
      if (claimed.count === 0) {
        throw ApiError.conflict('This slot is no longer available');
      }

      const appointment = await tx.appointment.create({
        data: {
          patient_id: patientProfile.id,
          slot_id: slot.id,
          reason: input.reason,
          status: appointment_status.PENDING,
          consultation_fee: slot.doctor_profile.consultation_fee ?? undefined,
        },
      });
      await notify(
        tx,
        slot.doctor_profile.user_id,
        appointment.id,
        'New appointment booking',
        'A patient booked one of your slots. Please confirm or reject it.',
      );

      return tx.appointment.findUniqueOrThrow({
        where: { id: appointment.id },
        include: appointmentInclude,
      });
    });
  },

  async listForPatient(patientUserId: string, query: ListAppointmentsQuery) {
    const profile = await prisma.patientProfile.findUnique({
      where: { user_id: patientUserId },
    });
    const page = query.page;
    const limit = query.limit;
    if (!profile) return { items: [], total: 0, page, limit };

    const where: Prisma.AppointmentWhereInput = {
      patient_id: profile.id,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            slot: {
              doctor_profile: {
                user: { name: { contains: query.q, mode: 'insensitive' as const } },
              },
            },
          }
        : {}),
    };
    const dir = query.sort === 'date_asc' ? 'asc' : 'desc';
    const [items, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        include: appointmentInclude,
        orderBy: [{ slot: { slot_date: dir } }, { slot: { start_time: dir } }],
        ...getPaginationArgs(page, limit),
      }),
      prisma.appointment.count({ where }),
    ]);
    return { items, total, page, limit };
  },

  async getMine(appointmentId: string, patientUserId: string) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: appointmentInclude,
    });
    if (!appointment) throw ApiError.notFound('Appointment not found');
    if (appointment.patient.user_id !== patientUserId) {
      throw ApiError.forbidden('You can only view your own appointments');
    }
    return appointment;
  },

  async listForDoctor(doctorUserId: string, query: ListAppointmentsQuery) {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { user_id: doctorUserId },
    });
    if (!doctor) throw ApiError.notFound('Doctor profile not found');

    const where: Prisma.AppointmentWhereInput = {
      slot: { doctor_id: doctor.id },
      ...(query.q
        ? {
            patient: {
              user: { name: { contains: query.q, mode: 'insensitive' as const } },
            },
          }
        : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const dir = query.sort === 'date_desc' ? 'desc' : 'asc';
    const page = query.page;
    const limit = query.limit;
    const [items, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        include: appointmentInclude,
        orderBy: [{ slot: { slot_date: dir } }, { slot: { start_time: dir } }],
        ...getPaginationArgs(page, limit),
      }),
      prisma.appointment.count({ where }),
    ]);
    return { items, total, page, limit };
  },

  async cancel(appointmentId: string, patientUserId: string, reason?: string) {
    return transition(
      appointmentId,
      [appointment_status.PENDING, appointment_status.CONFIRMED],
      async (tx, appt) => {
        if (appt.patient.user_id !== patientUserId) {
          throw ApiError.forbidden('You can only cancel your own appointments');
        }
        await tx.appointment.update({
          where: { id: appt.id },
          data: { status: appointment_status.CANCELLED, cancellation_reason: reason },
        });
        await tx.appointmentSlot.update({
          where: { id: appt.slot_id },
          data: { status: slot_status.AVAILABLE },
        });
        await queueRefundForAppointment(
          tx,
          appt.id,
          'Patient cancelled a paid appointment',
        );
        await notify(
          tx,
          appt.slot.doctor_profile.user_id,
          appt.id,
          'Appointment cancelled',
          'A patient cancelled their appointment.',
        );
      },
    );
  },

  async remove(appointmentId: string, patientUserId: string) {
    return prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findUnique({
        where: { id: appointmentId },
        include: {
          slot: true,
          patient: true,
          _count: { select: { payments: true } },
        },
      });
      if (!appointment) throw ApiError.notFound('Appointment not found');
      if (appointment.patient.user_id !== patientUserId) {
        throw ApiError.forbidden('You can only delete your own appointments');
      }
      if (appointment._count.payments > 0) {
        throw ApiError.conflict(
          'This appointment has payment records and cannot be deleted. Cancel it instead to keep the payment history.',
        );
      }
      const deletable: AppointmentStatus[] = [
        appointment_status.PENDING,
        appointment_status.CANCELLED,
        appointment_status.REJECTED,
      ];
      if (!deletable.includes(appointment.status)) {
        throw ApiError.conflict(
          'Only pending or closed unpaid appointments can be deleted',
        );
      }

      await tx.appointment.delete({ where: { id: appointmentId } });
      if (appointment.slot.status === slot_status.BOOKED) {
        await tx.appointmentSlot.update({
          where: { id: appointment.slot_id },
          data: { status: slot_status.AVAILABLE },
        });
      }
      return { id: appointmentId };
    });
  },

  async doctorAction(
    appointmentId: string,
    doctorUserId: string,
    action: 'confirm' | 'reject' | 'complete' | 'cancel',
    reason?: string,
  ) {
    const fromMap: Record<typeof action, AppointmentStatus[]> = {
      confirm: [appointment_status.PENDING],
      reject: [appointment_status.PENDING],
      complete: [appointment_status.CONFIRMED],
      cancel: [appointment_status.CONFIRMED],
    };
    const toMap: Record<typeof action, AppointmentStatus> = {
      confirm: appointment_status.CONFIRMED,
      reject: appointment_status.REJECTED,
      complete: appointment_status.COMPLETED,
      cancel: appointment_status.CANCELLED,
    };

    return transition(appointmentId, fromMap[action], async (tx, appt) => {
      if (appt.slot.doctor_profile.user_id !== doctorUserId) {
        throw ApiError.forbidden('You can only manage your own appointments');
      }
      if (action === 'confirm') {
        const paid = await tx.payment.findFirst({
          where: { appointment_id: appt.id, status: payment_status.PAID },
        });
        if (!paid) throw ApiError.conflict('This appointment cannot be confirmed until the patient has paid');
      }
      await tx.appointment.update({
        where: { id: appt.id },
        data: {
          status: toMap[action],
          ...(action === 'reject' ? { rejection_reason: reason } : {}),
          ...(action === 'cancel' ? { cancellation_reason: reason } : {}),
        },
      });
      if (action === 'reject' || action === 'cancel') {
        await tx.appointmentSlot.update({
          where: { id: appt.slot_id },
          data: { status: slot_status.AVAILABLE },
        });
      }
      if (action === 'reject' || action === 'cancel') {
        await queueRefundForAppointment(
          tx,
          appt.id,
          action === 'reject'
            ? 'Doctor rejected a paid appointment'
            : 'Doctor cancelled a paid appointment',
        );
      }
      const label =
        action === 'confirm'
          ? 'Appointment confirmed'
          : action === 'reject'
            ? 'Appointment rejected'
            : action === 'cancel'
              ? 'Appointment cancelled'
              : 'Appointment completed';
      const message = {
        confirm: 'Your appointment was confirmed.',
        reject: 'The doctor rejected your appointment. Any payment will be refunded.',
        cancel: 'The doctor cancelled your appointment. Any payment will be refunded.',
        complete: 'Your appointment was completed.',
      }[action];
      await notify(tx, appt.patient.user_id, appt.id, label, message);
    });
  },
};
