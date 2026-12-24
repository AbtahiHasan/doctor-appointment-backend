import { auth_provider, user_role, type Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { config } from '../../config';
import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';
import { getPaginationArgs } from '../../shared/pagination';
import type {
  CreateAvailabilityInput,
  CreateDoctorInput,
  GenerateSlotsInput,
  UpdateMyProfileInput,
  ListDoctorsQuery,
} from './doctors.validation';

const doctorInclude = {
  user: { select: { id: true, name: true, email: true, avatar_url: true, role: true } },
  specialization: true,
} satisfies Prisma.DoctorProfileInclude;

function parseTimeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTimeDate(minutes: number): Date {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return new Date(
    `1970-01-01T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`,
  );
}

function parseDateUTC(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export const doctorsService = {
  async createDoctor(input: CreateDoctorInput) {
    const specialization = await prisma.specialization.findUnique({
      where: { id: input.specialization_id },
    });
    if (!specialization) throw ApiError.badRequest('Specialization not found');

    const passwordHash = await bcrypt.hash(input.password, config.auth.bcryptRounds);
    const { name, email, password: _pw, specialization_id, ...profile } = input;

    return prisma.user.create({
      data: {
        name,
        email,
        password_hash: passwordHash,
        role: user_role.DOCTOR,
        auth_accounts: {
          create: { provider: auth_provider.LOCAL, provider_account_id: email },
        },
        doctor_profile: {
          create: { specialization_id, ...profile },
        },
      },
      include: { doctor_profile: { include: doctorInclude } },
    });
  },

  async listDoctors(query: ListDoctorsQuery) {
    const where: Prisma.DoctorProfileWhereInput = {
      is_approved: true,
      ...(query.specialization_id
        ? { specialization_id: query.specialization_id }
        : {}),
      ...(query.q
        ? {
            OR: [
              { user: { name: { contains: query.q, mode: 'insensitive' as const } } },
              {
                specialization: {
                  name: { contains: query.q, mode: 'insensitive' as const },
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
      name_asc: { user: { name: 'asc' } },
      fee_asc: { consultation_fee: { sort: 'asc', nulls: 'last' } },
      fee_desc: { consultation_fee: { sort: 'desc', nulls: 'last' } },
      experience_desc: { experience_years: { sort: 'desc', nulls: 'last' } },
    };
    const orderBy = orderByMap[query.sort];

    const [items, total] = await Promise.all([
      prisma.doctorProfile.findMany({
        where,
        include: doctorInclude,
        orderBy,
        ...getPaginationArgs(query.page, query.limit),
      }),
      prisma.doctorProfile.count({ where }),
    ]);

    return { items, total, page: query.page, limit: query.limit };
  },

  async getById(id: string) {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { id },
      include: { ...doctorInclude, availability: { orderBy: { day_of_week: 'asc' } } },
    });
    if (!doctor) throw ApiError.notFound('Doctor not found');
    return doctor;
  },

  async removeDoctor(id: string) {
    return prisma.$transaction(async (tx) => {
      const doctor = await tx.doctorProfile.findUnique({ where: { id } });
      if (!doctor) throw ApiError.notFound('Doctor not found');

      const appointmentCount = await tx.appointment.count({
        where: { slot: { doctor_id: id } },
      });
      if (appointmentCount > 0) {
        throw ApiError.conflict(
          'This doctor has appointment history and cannot be deleted. Revoke their approval or change their role instead.',
        );
      }

      await tx.appointmentSlot.deleteMany({ where: { doctor_id: id } });
      await tx.doctorProfile.delete({ where: { id } });
      await tx.patientProfile.upsert({
        where: { user_id: doctor.user_id },
        update: {},
        create: { user_id: doctor.user_id },
      });
      await tx.user.update({
        where: { id: doctor.user_id },
        data: { role: user_role.PATIENT },
      });
      // Force a fresh login so the access token no longer carries DOCTOR.
      await tx.refreshToken.updateMany({
        where: { user_id: doctor.user_id, revoked_at: null },
        data: { revoked_at: new Date() },
      });

      return { id };
    });
  },

  async getProfileByUserId(userId: string) {
    const doctor = await prisma.doctorProfile.findUnique({
      where: { user_id: userId },
      include: doctorInclude,
    });
    if (!doctor) throw ApiError.notFound('Doctor profile not found');
    return doctor;
  },

  async updateMyProfile(userId: string, input: UpdateMyProfileInput) {
    const doctor = await this.getProfileByUserId(userId);
    return prisma.doctorProfile.update({
      where: { id: doctor.id },
      data: input,
      include: doctorInclude,
    });
  },

  async createAvailability(userId: string, input: CreateAvailabilityInput) {
    if (input.end_time <= input.start_time) {
      throw ApiError.badRequest('end_time must be after start_time');
    }
    const doctor = await this.getProfileByUserId(userId);
    return prisma.doctorAvailability.create({
      data: {
        doctor_id: doctor.id,
        day_of_week: input.day_of_week,
        start_time: minutesToTimeDate(parseTimeToMinutes(input.start_time)),
        end_time: minutesToTimeDate(parseTimeToMinutes(input.end_time)),
        slot_duration_minutes: input.slot_duration_minutes ?? 30,
        is_active: input.is_active ?? true,
      },
    });
  },

  async listMyAvailability(userId: string) {
    const doctor = await this.getProfileByUserId(userId);
    return prisma.doctorAvailability.findMany({
      where: { doctor_id: doctor.id },
      orderBy: [{ day_of_week: 'asc' }, { start_time: 'asc' }],
    });
  },

  async deleteAvailability(userId: string, availabilityId: string) {
    const doctor = await this.getProfileByUserId(userId);
    const deleted = await prisma.doctorAvailability.deleteMany({
      where: { id: availabilityId, doctor_id: doctor.id },
    });
    if (deleted.count === 0) throw ApiError.notFound('Availability not found');
  },

  async generateSlots(doctorProfileId: string, input: GenerateSlotsInput) {
    const doctor = await this.getById(doctorProfileId);
    const availability = await prisma.doctorAvailability.findMany({
      where: { doctor_id: doctor.id, is_active: true },
    });
    if (availability.length === 0) {
      throw ApiError.badRequest('Doctor has no active availability');
    }

    const data: Prisma.AppointmentSlotCreateManyInput[] = [];
    const cursor = parseDateUTC(input.start_date);
    const end = parseDateUTC(input.end_date);

    while (cursor.getTime() <= end.getTime()) {
      const dayOfWeek = cursor.getUTCDay();
      for (const slot of availability.filter((a) => a.day_of_week === dayOfWeek)) {
        const startMinutes = slot.start_time.getUTCHours() * 60 + slot.start_time.getUTCMinutes();
        const endMinutes = slot.end_time.getUTCHours() * 60 + slot.end_time.getUTCMinutes();
        for (
          let t = startMinutes;
          t + slot.slot_duration_minutes <= endMinutes;
          t += slot.slot_duration_minutes
        ) {
          data.push({
            doctor_id: doctor.id,
            slot_date: new Date(cursor.getTime()),
            start_time: minutesToTimeDate(t),
            end_time: minutesToTimeDate(t + slot.slot_duration_minutes),
          });
        }
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const result = await prisma.appointmentSlot.createMany({ data, skipDuplicates: true });
    return { created: result.count, doctor_id: doctor.id };
  },

  async listSlots(doctorProfileId: string, date: string) {
    await this.getById(doctorProfileId);
    return prisma.appointmentSlot.findMany({
      where: { doctor_id: doctorProfileId, slot_date: parseDateUTC(date) },
      orderBy: { start_time: 'asc' },
    });
  },
};
