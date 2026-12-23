import { createHash, randomBytes } from 'crypto';
import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../../config';
import { prisma } from '../../prisma/client';
import type { AuthUser } from '../../types/express';

function baseCookieOptions(): CookieOptions {
  const isProd = config.app.isProduction;
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
  };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function issueTokens(res: Response, user: AuthUser): Promise<void> {
  const accessToken = jwt.sign(
    { role: user.role },
    config.auth.accessSecret,
    {
      subject: user.id,
      expiresIn: config.auth.accessExpiresIn as jwt.SignOptions['expiresIn'],
    },
  );

  const refreshToken = randomBytes(config.auth.refreshTokenBytes).toString('hex');
  const expiresAt = new Date(
    Date.now() + config.auth.refreshExpiresDays * 24 * 60 * 60 * 1000,
  );
  await prisma.refreshToken.create({
    data: { user_id: user.id, token_hash: hashToken(refreshToken), expires_at: expiresAt },
  });

  res.cookie(config.auth.accessCookieName, accessToken, {
    ...baseCookieOptions(),
    path: '/',
  });
  res.cookie(config.auth.refreshCookieName, refreshToken, {
    ...baseCookieOptions(),
    path: config.auth.refreshCookiePath,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(config.auth.accessCookieName, { ...baseCookieOptions(), path: '/' });
  res.clearCookie(config.auth.refreshCookieName, {
    ...baseCookieOptions(),
    path: config.auth.refreshCookiePath,
  });
}
