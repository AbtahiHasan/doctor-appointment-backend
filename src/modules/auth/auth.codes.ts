import { randomBytes } from 'crypto';
import { prisma } from '../../prisma/client';
import { ApiError } from '../../shared/ApiError';
import { hashToken } from './auth.tokens';
import { publicUserSelect, type PublicUser } from './auth.service';

/** One-time codes are only valid long enough for the SPA to exchange them. */
const CODE_TTL_MS = 60 * 1000;

/**
 * Creates a short-lived, single-use code that the frontend exchanges for a
 * token pair after the Google OAuth redirect. Keeps tokens out of URLs.
 */
export async function createOAuthCode(userId: string): Promise<string> {
  const code = randomBytes(32).toString('hex');
  await prisma.oAuthCode.create({
    data: {
      user_id: userId,
      code_hash: hashToken(code),
      expires_at: new Date(Date.now() + CODE_TTL_MS),
    },
  });
  return code;
}

export async function consumeOAuthCode(code: string): Promise<PublicUser> {
  const stored = await prisma.oAuthCode.findUnique({
    where: { code_hash: hashToken(code) },
    include: { user: { select: publicUserSelect } },
  });

  if (!stored || stored.used_at || stored.expires_at.getTime() < Date.now()) {
    throw ApiError.unauthorized('Invalid or expired sign-in code');
  }

  const claimed = await prisma.oAuthCode.updateMany({
    where: { id: stored.id, used_at: null },
    data: { used_at: new Date() },
  });
  if (claimed.count === 0) {
    throw ApiError.unauthorized('Sign-in code already used');
  }

  return stored.user;
}
