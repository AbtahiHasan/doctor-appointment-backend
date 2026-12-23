import type { Prisma } from '@prisma/client';
import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';
import type { z } from 'zod';
import type { updatePatientProfileSchema } from './patients.validation';

type UpdateInput = z.infer<typeof updatePatientProfileSchema>;

const patientInclude = {
  user: { select: { id: true, name: true, email: true, phone: true, avatar_url: true, role: true } },
} satisfies Prisma.PatientProfileInclude;

export const patientsService = {
  async getMyProfile(userId: string) {
    const profile = await prisma.patientProfile.findUnique({
      where: { user_id: userId },
      include: patientInclude,
    });
    if (!profile) throw ApiError.notFound('Patient profile not found');
    return profile;
  },

  async updateMyProfile(userId: string, input: UpdateInput) {
    const profile = await this.getMyProfile(userId);
    return prisma.patientProfile.update({
      where: { id: profile.id },
      data: input,
      include: patientInclude,
    });
  },
};
