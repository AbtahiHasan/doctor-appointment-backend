import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';

export const usersService = {
  async list() {
    return prisma.user.findMany({ orderBy: { created_at: 'desc' } });
  },

  async getById(id: string) {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw ApiError.notFound('User not found');
    return user;
  },
};
