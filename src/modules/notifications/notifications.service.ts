import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';

export const notificationsService = {
  async listForUser(userId: string) {
    return prisma.notification.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
  },

  async unreadCount(userId: string) {
    return prisma.notification.count({ where: { user_id: userId, is_read: false } });
  },

  async markAllRead(userId: string) {
    const result = await prisma.notification.updateMany({
      where: { user_id: userId, is_read: false },
      data: { is_read: true },
    });
    return { updated: result.count };
  },

  async markRead(userId: string, id: string) {
    const updated = await prisma.notification.updateMany({
      where: { id, user_id: userId },
      data: { is_read: true },
    });
    if (updated.count === 0) throw ApiError.notFound('Notification not found');
    return prisma.notification.findUniqueOrThrow({ where: { id } });
  },
};
