import { auth_provider, user_role, type Prisma, type User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { config } from '../../config';
import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';
import type { AuthUser } from '../../types/express';
import { exchangeCodeForProfile, type GoogleProfile } from './auth.google';
import { createTokens, hashToken, type TokenPair } from './auth.tokens';
import type { LoginInput, RegisterInput } from './auth.validation';

export const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  avatar_url: true,
  role: true,
  is_verified: true,
  is_active: true,
  created_at: true,
  updated_at: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

function toAuthUser(user: Pick<User, 'id' | 'role'>): AuthUser {
  return { id: user.id, role: user.role };
}

export const authService = {
  async register(input: RegisterInput): Promise<PublicUser> {
    const passwordHash = await bcrypt.hash(input.password, config.auth.bcryptRounds);

    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        password_hash: passwordHash,
        phone: input.phone,
        role: user_role.PATIENT,
        auth_accounts: {
          create: { provider: auth_provider.LOCAL, provider_account_id: input.email },
        },
        patient_profile: { create: {} },
      },
      select: publicUserSelect,
    });
    return user;
  },

  async login(input: LoginInput): Promise<{ user: PublicUser; authUser: AuthUser }> {
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    const invalid = () => ApiError.unauthorized('Invalid email or password');

    if (!user || !user.password_hash) throw invalid();
    const passwordMatches = await bcrypt.compare(input.password, user.password_hash);
    if (!passwordMatches) throw invalid();
    if (!user.is_active) throw ApiError.forbidden('Account is disabled');

    return {
      user: await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        select: publicUserSelect,
      }),
      authUser: toAuthUser(user),
    };
  },

  async handleGoogleCallback(code: string): Promise<{ user: PublicUser; authUser: AuthUser }> {
    const profile = await exchangeCodeForProfile(code);
    const user = await this.findOrCreateGoogleUser(profile);
    return { user, authUser: toAuthUser(user) };
  },

  async findOrCreateGoogleUser(profile: GoogleProfile): Promise<PublicUser> {
    if (!profile.email_verified) {
      throw ApiError.badRequest('Google account email is not verified');
    }

    return prisma.$transaction(async (tx) => {
      const byAccount = await tx.authAccount.findUnique({
        where: {
          provider_provider_account_id: {
            provider: auth_provider.GOOGLE,
            provider_account_id: profile.sub,
          },
        },
        include: { user: { select: publicUserSelect } },
      });
      if (byAccount) return byAccount.user;

      const byEmail = await tx.user.findUnique({
        where: { email: profile.email },
        select: publicUserSelect,
      });
      if (byEmail) {
        // Google proved ownership of this email — link the account to the existing user.
        await tx.authAccount.create({
          data: {
            user_id: byEmail.id,
            provider: auth_provider.GOOGLE,
            provider_account_id: profile.sub,
          },
        });
        return tx.user.update({
          where: { id: byEmail.id },
          data: {
            is_verified: true,
            avatar_url: byEmail.avatar_url ?? profile.picture,
          },
          select: publicUserSelect,
        });
      }

      return tx.user.create({
        data: {
          name: profile.name,
          email: profile.email,
          avatar_url: profile.picture,
          role: user_role.PATIENT,
          is_verified: true,
          auth_accounts: {
            create: { provider: auth_provider.GOOGLE, provider_account_id: profile.sub },
          },
          patient_profile: { create: {} },
        },
        select: publicUserSelect,
      });
    });
  },

  async rotateRefreshToken(
    refreshToken: string | undefined,
  ): Promise<{ user: PublicUser; tokens: TokenPair }> {
    if (!refreshToken) throw ApiError.unauthorized('Refresh token required');

    const stored = await prisma.refreshToken.findUnique({
      where: { token_hash: hashToken(refreshToken) },
      include: { user: { select: publicUserSelect } },
    });
    if (!stored || stored.revoked_at || stored.expires_at.getTime() < Date.now()) {
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }
    if (!stored.user.is_active) throw ApiError.forbidden('Account is disabled');

    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revoked_at: new Date() },
    });
    const tokens = await createTokens(toAuthUser(stored.user));
    return { user: stored.user, tokens };
  },

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await prisma.refreshToken.updateMany({
      where: { token_hash: hashToken(refreshToken), revoked_at: null },
      data: { revoked_at: new Date() },
    });
  },

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: publicUserSelect,
    });
    if (!user) throw ApiError.notFound('User not found');
    return user;
  },
};
