import { slot_status, type Prisma } from '@prisma/client';
import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';
import { getPaginationArgs } from '../../shared/pagination';
import type { ListPublicDoctorsQuery } from './public.validation';

const publicDoctorSelect = {
  id: true,
  qualification: true,
  experience_years: true,
  bio: true,
  consultation_fee: true,
  is_approved: true,
  created_at: true,
  user: {
    select: { name: true, avatar_url: true },
  },
  specialization: {
    select: { id: true, name: true, description: true },
  },
} satisfies Prisma.DoctorProfileSelect;

function todayUTC(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Earliest AVAILABLE slot date per doctor, keyed by doctor id. */
async function nextAvailableDates(doctorIds: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (doctorIds.length === 0) return result;

  const slots = await prisma.appointmentSlot.findMany({
    where: {
      doctor_id: { in: doctorIds },
      status: slot_status.AVAILABLE,
      slot_date: { gte: todayUTC() },
    },
    orderBy: [{ doctor_id: 'asc' }, { slot_date: 'asc' }, { start_time: 'asc' }],
    distinct: ['doctor_id'],
    select: { doctor_id: true, slot_date: true },
  });

  for (const slot of slots) {
    result.set(slot.doctor_id, slot.slot_date.toISOString().slice(0, 10));
  }
  return result;
}

export const publicService = {
  async stats() {
    const [doctors, specializations] = await Promise.all([
      prisma.doctorProfile.count({ where: { is_approved: true } }),
      prisma.specialization.count(),
    ]);
    return { doctors, specializations };
  },

  async listSpecializations() {
    const specializations = await prisma.specialization.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        description: true,
        _count: {
          select: {
            doctor_profiles: { where: { is_approved: true } },
          },
        },
      },
    });

    return specializations
      .map(({ _count, ...specialization }) => ({
        ...specialization,
        doctor_count: _count.doctor_profiles,
      }))
      .sort(
        (a, b) =>
          b.doctor_count - a.doctor_count || a.name.localeCompare(b.name),
      );
  },

  async listDoctors(query: ListPublicDoctorsQuery) {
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
      ListPublicDoctorsQuery['sort'],
      Prisma.DoctorProfileOrderByWithRelationInput
    > = {
      newest: { created_at: 'desc' },
      name_asc: { user: { name: 'asc' } },
      fee_asc: { consultation_fee: { sort: 'asc', nulls: 'last' } },
      fee_desc: { consultation_fee: { sort: 'desc', nulls: 'last' } },
      experience_desc: { experience_years: { sort: 'desc', nulls: 'last' } },
    };

    const [rows, total] = await Promise.all([
      prisma.doctorProfile.findMany({
        where,
        select: publicDoctorSelect,
        orderBy: orderByMap[query.sort],
        ...getPaginationArgs(query.page, query.limit),
      }),
      prisma.doctorProfile.count({ where }),
    ]);

    const nextDates = await nextAvailableDates(rows.map((row) => row.id));
    const items = rows.map((row) => ({
      ...row,
      next_available_date: nextDates.get(row.id) ?? null,
    }));

    return { items, total, page: query.page, limit: query.limit };
  },

  async getDoctorById(id: string) {
    const doctor = await prisma.doctorProfile.findFirst({
      where: { id, is_approved: true },
      select: {
        ...publicDoctorSelect,
        availability: {
          where: { is_active: true },
          orderBy: [{ day_of_week: 'asc' }, { start_time: 'asc' }],
          select: {
            id: true,
            day_of_week: true,
            start_time: true,
            end_time: true,
            slot_duration_minutes: true,
          },
        },
      },
    });

    if (!doctor) throw ApiError.notFound('Doctor not found');

    const nextDates = await nextAvailableDates([doctor.id]);

    return {
      ...doctor,
      next_available_date: nextDates.get(doctor.id) ?? null,
    };
  },
};
