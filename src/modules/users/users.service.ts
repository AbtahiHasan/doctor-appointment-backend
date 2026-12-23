import { auth_provider } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { config } from '../../config';
import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';
import { publicUserSelect } from '../auth/auth.service';
import { hashToken } from '../auth/auth.tokens';
import type { ChangePasswordInput, UpdateMeInput } from './users.validation';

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

  async updateMe(userId: string, input: UpdateMeInput) {
    return prisma.$transaction(async (tx) => {
      const current = await tx.user.findUniqueOrThrow({ where: { id: userId } });

      const updated = await tx.user.update({
        where: { id: userId },
        data: input,
        select: publicUserSelect,
      });

      if (input.email && input.email !== current.email) {
        await tx.authAccount.updateMany({
          where: { user_id: userId, provider: auth_provider.LOCAL },
          data: { provider_account_id: input.email },
        });
      }

      return updated;
    });
  },

  async changePassword(
    userId: string,
    input: ChangePasswordInput,
    currentRefreshToken?: string,
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw ApiError.notFound('User not found');
    if (!user.password_hash) {
      throw ApiError.badRequest(
        'Password login is not enabled for this account. Use Google sign-in.',
      );
    }

    const matches = await bcrypt.compare(input.current_password, user.password_hash);
    if (!matches) {
      throw ApiError.unauthorized('Current password is incorrect');
    }

    const newHash = await bcrypt.hash(input.new_password, config.auth.bcryptRounds);
    const currentTokenHash = currentRefreshToken
      ? hashToken(currentRefreshToken)
      : undefined;

    await prisma.$transaction([
      prisma.user.update({ where: { id: userId }, data: { password_hash: newHash } }),
      // Revoke every other session; keep the current refresh token valid.
      prisma.refreshToken.updateMany({
        where: {
          user_id: userId,
          revoked_at: null,
          ...(currentTokenHash ? { token_hash: { not: currentTokenHash } } : {}),
        },
        data: { revoked_at: new Date() },
      }),
    ]);

    return prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: publicUserSelect,
    });
  },
};
