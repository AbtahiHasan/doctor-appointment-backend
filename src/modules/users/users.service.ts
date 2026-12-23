import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';
import { publicUserSelect } from '../auth/auth.service';

export const usersService = {
  async list() {
    return prisma.user.findMany({
      orderBy: { created_at: 'desc' },
      select: publicUserSelect,
    });
  },

  async getById(id: string) {
    const user = await prisma.user.findUnique({ where: { id }, select: publicUserSelect });
    if (!user) throw ApiError.notFound('User not found');
    return user;
  },
};
