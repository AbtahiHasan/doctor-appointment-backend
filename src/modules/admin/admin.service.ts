import bcrypt from 'bcryptjs';
import { payment_status, slot_status, user_role, type Prisma } from '@prisma/client';
import { config } from '../../config';
import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';
import { getPaginationArgs } from '../../shared/pagination';
import { publicUserSelect } from '../auth/auth.service';
import type {
  ListAppointmentsQuery,
  ListDoctorsQuery,
  ListPatientsQuery,
  ListPaymentsQuery,
  ListUsersQuery,
  UpdateDoctorInput,
  UpdateUserInput,
} from './admin.validation';

const adminDoctorInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatar_url: true,
      is_active: true,
      created_at: true,
    },
  },
  specialization: true,
  _count: { select: { slots: true, availability: true } },
} satisfies Prisma.DoctorProfileInclude;

const adminAppointmentInclude = {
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
      user: {
        select: { id: true, name: true, email: true, phone: true, avatar_url: true },
      },
    },
  },
  payments: {
    orderBy: { created_at: 'desc' },
    take: 1,
    select: {
      id: true,
      status: true,
      amount: true,
      currency: true,
      transaction_id: true,
      paid_at: true,
    },
  },
} satisfies Prisma.AppointmentInclude;

const adminPaymentInclude = {
  appointment: {
    include: {
      slot: {
        include: {
          doctor_profile: {
            include: {
              user: { select: { id: true, name: true, email: true, avatar_url: true } },
              specialization: { select: { id: true, name: true } },
            },
          },
        },
      },
      patient: {
        include: {
          user: { select: { id: true, name: true, email: true, avatar_url: true } },
        },
      },
    },
  },
} satisfies Prisma.PaymentInclude;

const adminUserSelect = {
  ...publicUserSelect,
  patient_profile: {
    select: { id: true, date_of_birth: true, address: true },
  },
  doctor_profile: {
    select: {
      id: true,
      is_approved: true,
      specialization_id: true,
      medical_license_number: true,
      qualification: true,
      experience_years: true,
      bio: true,
      consultation_fee: true,
      specialization: { select: { name: true } },
    },
  },
} satisfies Prisma.UserSelect;

const adminPatientInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatar_url: true,
      is_active: true,
      created_at: true,
    },
  },
  _count: { select: { appointments: true } },
} satisfies Prisma.PatientProfileInclude;

function todayUTC(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function parseDateUTC(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Last millisecond of the given `YYYY-MM-DD` day, so `to` is inclusive. */
function endOfDateUTC(date: string): Date {
  return new Date(parseDateUTC(date).getTime() + 24 * 60 * 60 * 1000 - 1);
}

export const adminService = {
  async stats() {
    const [
      totalUsers,
      activeUsers,
      patientUsers,
      doctorUsers,
      adminUsers,
      doctorProfiles,
      approvedDoctors,
      specializations,
      statusGroups,
      todayAppointments,
      totalAppointments,
      paymentGroups,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { is_active: true } }),
      prisma.user.count({ where: { role: user_role.PATIENT } }),
      prisma.user.count({ where: { role: user_role.DOCTOR } }),
      prisma.user.count({ where: { role: user_role.ADMIN } }),
      prisma.doctorProfile.count(),
      prisma.doctorProfile.count({ where: { is_approved: true } }),
      prisma.specialization.count(),
      prisma.appointment.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.appointment.count({ where: { slot: { slot_date: todayUTC() } } }),
      prisma.appointment.count(),
      prisma.payment.groupBy({
        by: ['status'],
        _count: { _all: true },
        _sum: { amount: true },
      }),
    ]);

    const byStatus = {
      PENDING: 0,
      CONFIRMED: 0,
      REJECTED: 0,
      CANCELLED: 0,
      COMPLETED: 0,
    };
    for (const group of statusGroups) {
      byStatus[group.status] = group._count._all;
    }

    const paymentByStatus = {
      PENDING: 0,
      PAID: 0,
      FAILED: 0,
      CANCELLED: 0,
      REFUNDED: 0,
    };
    for (const group of paymentGroups) {
      paymentByStatus[group.status] = group._count._all;
    }

    const totalPayments = paymentGroups.reduce(
      (sum, group) => sum + group._count._all,
      0,
    );
    const paidGroup = paymentGroups.find(
      (group) => group.status === payment_status.PAID,
    );

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        patients: patientUsers,
        doctors: doctorUsers,
        admins: adminUsers,
      },
      doctors: {
        total: doctorProfiles,
        approved: approvedDoctors,
        pending: doctorProfiles - approvedDoctors,
      },
      appointments: {
        total: totalAppointments,
        today: todayAppointments,
        ...byStatus,
      },
      payments: {
        total: totalPayments,
        ...paymentByStatus,
        revenue: Number(paidGroup?._sum.amount ?? 0),
      },
      specializations,
    };
  },

  async listDoctors(query: ListDoctorsQuery) {
    const where: Prisma.DoctorProfileWhereInput = {
      ...(query.is_approved !== undefined ? { is_approved: query.is_approved } : {}),
      ...(query.specialization_id ? { specialization_id: query.specialization_id } : {}),
      ...(query.q
        ? {
            OR: [
              { user: { name: { contains: query.q, mode: 'insensitive' as const } } },
              { user: { email: { contains: query.q, mode: 'insensitive' as const } } },
              {
                medical_license_number: {
                  contains: query.q,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };

    const orderByMap: Record<
      ListDoctorsQuery['sort'],
      Prisma.DoctorProfileOrderByWithRelationInput
    > = {
      newest: { created_at: 'desc' },
      oldest: { created_at: 'asc' },
      name_asc: { user: { name: 'asc' } },
      fee_desc: { consultation_fee: { sort: 'desc', nulls: 'last' } },
    };

    const [items, total] = await Promise.all([
      prisma.doctorProfile.findMany({
        where,
        include: adminDoctorInclude,
        orderBy: orderByMap[query.sort],
        ...getPaginationArgs(query.page, query.limit),
      }),
      prisma.doctorProfile.count({ where }),
    ]);

    return { items, total, page: query.page, limit: query.limit };
  },

  async updateDoctorApproval(id: string, isApproved: boolean) {
    const doctor = await prisma.doctorProfile.findUnique({ where: { id } });
    if (!doctor) throw ApiError.notFound('Doctor not found');

    return prisma.doctorProfile.update({
      where: { id },
      data: { is_approved: isApproved },
      include: adminDoctorInclude,
    });
  },

  async updateDoctor(id: string, input: UpdateDoctorInput) {
    const doctor = await prisma.doctorProfile.findUnique({ where: { id } });
    if (!doctor) throw ApiError.notFound('Doctor not found');

    if (input.specialization_id) {
      const specialization = await prisma.specialization.findUnique({
        where: { id: input.specialization_id },
      });
      if (!specialization) throw ApiError.badRequest('Specialization not found');
    }

    return prisma.doctorProfile.update({
      where: { id },
      data: input,
      include: adminDoctorInclude,
    });
  },

  async listAppointments(query: ListAppointmentsQuery) {
    const where: Prisma.AppointmentWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              {
                patient: {
                  user: { name: { contains: query.q, mode: 'insensitive' as const } },
                },
              },
              {
                patient: {
                  user: { email: { contains: query.q, mode: 'insensitive' as const } },
                },
              },
              {
                slot: {
                  doctor_profile: {
                    user: {
                      name: { contains: query.q, mode: 'insensitive' as const },
                    },
                  },
                },
              },
            ],
          }
        : {}),
      ...(query.from || query.to
        ? {
            slot: {
              ...(query.from ? { slot_date: { gte: parseDateUTC(query.from) } } : {}),
              ...(query.to ? { slot_date: { lte: parseDateUTC(query.to) } } : {}),
            },
          }
        : {}),
    };

    const orderBy: Prisma.AppointmentOrderByWithRelationInput[] =
      query.sort === 'created_desc'
        ? [{ created_at: 'desc' }]
        : [
            { slot: { slot_date: query.sort === 'date_asc' ? 'asc' : 'desc' } },
            { slot: { start_time: query.sort === 'date_asc' ? 'asc' : 'desc' } },
          ];

    const [items, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
        include: adminAppointmentInclude,
        orderBy,
        ...getPaginationArgs(query.page, query.limit),
      }),
      prisma.appointment.count({ where }),
    ]);

    return { items, total, page: query.page, limit: query.limit };
  },

  async getAppointment(id: string) {
    const appointment = await prisma.appointment.findUnique({
      where: { id },
      include: adminAppointmentInclude,
    });
    if (!appointment) throw ApiError.notFound('Appointment not found');
    return appointment;
  },

  async listPatients(query: ListPatientsQuery) {
    const where: Prisma.PatientProfileWhereInput = {
      ...(query.q
        ? {
            user: {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' as const } },
                { email: { contains: query.q, mode: 'insensitive' as const } },
                { phone: { contains: query.q, mode: 'insensitive' as const } },
              ],
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.patientProfile.findMany({
        where,
        include: adminPatientInclude,
        orderBy: { created_at: 'desc' },
        ...getPaginationArgs(query.page, query.limit),
      }),
      prisma.patientProfile.count({ where }),
    ]);

    return { items, total, page: query.page, limit: query.limit };
  },

  async listUsers(query: ListUsersQuery) {
    const where: Prisma.UserWhereInput = {
      ...(query.role ? { role: query.role } : {}),
      ...(query.is_active !== undefined ? { is_active: query.is_active } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' as const } },
              { email: { contains: query.q, mode: 'insensitive' as const } },
              { phone: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: adminUserSelect,
        orderBy: { created_at: 'desc' },
        ...getPaginationArgs(query.page, query.limit),
      }),
      prisma.user.count({ where }),
    ]);

    return { items, total, page: query.page, limit: query.limit };
  },

  async listPayments(query: ListPaymentsQuery) {
    const where: Prisma.PaymentWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to
        ? {
            created_at: {
              ...(query.from ? { gte: parseDateUTC(query.from) } : {}),
              ...(query.to
                ? { lte: endOfDateUTC(query.to) }
                : {}),
            },
          }
        : {}),
      ...(query.q
        ? {
            OR: [
              { transaction_id: { contains: query.q, mode: 'insensitive' as const } },
              {
                appointment: {
                  patient: {
                    user: { name: { contains: query.q, mode: 'insensitive' as const } },
                  },
                },
              },
              {
                appointment: {
                  patient: {
                    user: { email: { contains: query.q, mode: 'insensitive' as const } },
                  },
                },
              },
              {
                appointment: {
                  slot: {
                    doctor_profile: {
                      user: {
                        name: { contains: query.q, mode: 'insensitive' as const },
                      },
                    },
                  },
                },
              },
            ],
          }
        : {}),
    };

    const orderByMap: Record<
      ListPaymentsQuery['sort'],
      Prisma.PaymentOrderByWithRelationInput
    > = {
      newest: { created_at: 'desc' },
      oldest: { created_at: 'asc' },
      amount_desc: { amount: 'desc' },
      amount_asc: { amount: 'asc' },
    };

    const [items, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: adminPaymentInclude,
        orderBy: orderByMap[query.sort],
        ...getPaginationArgs(query.page, query.limit),
      }),
      prisma.payment.count({ where }),
    ]);

    return { items, total, page: query.page, limit: query.limit };
  },

  async deleteAppointment(id: string) {
    return prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findUnique({
        where: { id },
        include: {
          slot: true,
          _count: { select: { payments: true } },
        },
      });
      if (!appointment) throw ApiError.notFound('Appointment not found');
      if (appointment._count.payments > 0) {
        throw ApiError.conflict(
          'Appointments with payment records cannot be deleted. Cancel it instead to keep the payment history.',
        );
      }

      await tx.appointment.delete({ where: { id } });
      if (appointment.slot.status === slot_status.BOOKED) {
        await tx.appointmentSlot.update({
          where: { id: appointment.slot_id },
          data: { status: slot_status.AVAILABLE },
        });
      }
      return { id };
    });
  },

  async updateUser(actorId: string, userId: string, input: UpdateUserInput) {
    if (actorId === userId && (input.role !== undefined || input.is_active !== undefined)) {
      throw ApiError.forbidden('You cannot change your own role or status');
    }

    const passwordHash = input.password
      ? await bcrypt.hash(input.password, config.auth.bcryptRounds)
      : undefined;

    return prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: userId },
        include: {
          patient_profile: { select: { id: true } },
          doctor_profile: { select: { id: true, is_approved: true } },
        },
      });
      if (!target) throw ApiError.notFound('User not found');

      const nextRole = input.role ?? target.role;
      const deactivating = input.is_active === false && target.is_active;
      const leavingAdmin =
        target.role === user_role.ADMIN &&
        (nextRole !== user_role.ADMIN || deactivating);

      if (leavingAdmin) {
        const otherActiveAdmins = await tx.user.count({
          where: {
            role: user_role.ADMIN,
            is_active: true,
            id: { not: userId },
          },
        });
        if (otherActiveAdmins === 0) {
          throw ApiError.conflict(
            'The last active admin cannot be demoted or deactivated',
          );
        }
      }

      if (input.specialization_id) {
        const specialization = await tx.specialization.findUnique({
          where: { id: input.specialization_id },
        });
        if (!specialization) throw ApiError.badRequest('Specialization not found');
      }

      const doctorData = {
        ...(input.specialization_id
          ? { specialization_id: input.specialization_id }
          : {}),
        ...(input.medical_license_number
          ? { medical_license_number: input.medical_license_number }
          : {}),
        ...(input.qualification !== undefined
          ? { qualification: input.qualification }
          : {}),
        ...(input.experience_years !== undefined
          ? { experience_years: input.experience_years }
          : {}),
        ...(input.bio !== undefined ? { bio: input.bio } : {}),
        ...(input.consultation_fee !== undefined
          ? { consultation_fee: input.consultation_fee }
          : {}),
        ...(input.is_approved !== undefined
          ? { is_approved: input.is_approved }
          : {}),
      };

      if (nextRole === user_role.DOCTOR) {
        if (!target.doctor_profile) {
          if (!input.specialization_id) {
            throw ApiError.badRequest(
              'A specialization is required to make this user a doctor',
            );
          }
          if (!input.medical_license_number) {
            throw ApiError.badRequest(
              'A medical license number is required to make this user a doctor',
            );
          }

          await tx.doctorProfile.create({
            data: {
              user_id: userId,
              specialization_id: input.specialization_id,
              medical_license_number: input.medical_license_number,
              qualification: input.qualification ?? null,
              experience_years: input.experience_years ?? null,
              bio: input.bio ?? null,
              consultation_fee: input.consultation_fee ?? null,
              is_approved: input.is_approved ?? false,
            },
          });
        } else if (Object.keys(doctorData).length > 0) {
          await tx.doctorProfile.update({
            where: { id: target.doctor_profile.id },
            data: doctorData,
          });
        }
      }

      if (
        target.role === user_role.DOCTOR &&
        nextRole !== user_role.DOCTOR &&
        target.doctor_profile
      ) {
        // Keep the profile for re-promotion, but hide it from public listings.
        await tx.doctorProfile.update({
          where: { id: target.doctor_profile.id },
          data: { is_approved: false },
        });
      }

      const patientData = {
        ...(input.date_of_birth !== undefined
          ? {
              date_of_birth: input.date_of_birth
                ? parseDateUTC(input.date_of_birth)
                : null,
            }
          : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
      };

      if (Object.keys(patientData).length > 0) {
        if (target.patient_profile) {
          await tx.patientProfile.update({
            where: { id: target.patient_profile.id },
            data: patientData,
          });
        } else {
          await tx.patientProfile.create({
            data: { user_id: userId, ...patientData },
          });
        }
      } else if (nextRole === user_role.PATIENT && !target.patient_profile) {
        await tx.patientProfile.create({ data: { user_id: userId } });
      }

      if (deactivating || (passwordHash && actorId !== userId)) {
        await tx.refreshToken.updateMany({
          where: { user_id: userId, revoked_at: null },
          data: { revoked_at: new Date() },
        });
      }

      return tx.user.update({
        where: { id: userId },
        data: {
          role: nextRole,
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(passwordHash ? { password_hash: passwordHash } : {}),
          ...(input.is_active !== undefined ? { is_active: input.is_active } : {}),
        },
        select: adminUserSelect,
      });
    });
  },
};
