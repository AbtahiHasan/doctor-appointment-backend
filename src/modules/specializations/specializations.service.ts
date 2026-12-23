import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';
import type { CreateSpecializationInput, UpdateSpecializationInput } from './specializations.validation';

export const specializationsService = {
  async list() {
    return prisma.specialization.findMany({ orderBy: { name: 'asc' } });
  },

  async getById(id: string) {
    const specialization = await prisma.specialization.findUnique({ where: { id } });
    if (!specialization) throw ApiError.notFound('Specialization not found');
    return specialization;
  },

  async create(input: CreateSpecializationInput) {
    return prisma.specialization.create({ data: input });
  },

  async update(id: string, input: UpdateSpecializationInput) {
    await this.getById(id);
    return prisma.specialization.update({ where: { id }, data: input });
  },

  async remove(id: string) {
    await this.getById(id);
    await prisma.specialization.delete({ where: { id } });
  },
};
