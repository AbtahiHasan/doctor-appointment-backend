import { createHash, randomBytes } from 'crypto';
import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../../config';
import { prisma } from '../../prisma/client';
import type { AuthUser } from '../../types/express';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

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

/**
 * Creates an access/refresh token pair and persists the refresh token hash.
 * Tokens are returned to the caller (API response body) rather than set as
 * cookies — the client stores them and sends the access token as a bearer.
 */
export async function createTokens(user: AuthUser): Promise<TokenPair> {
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

  return { accessToken, refreshToken };
}

/** Clears cookies left behind by the previous cookie-based auth flow. */
export function clearAuthCookies(res: Response): void {
  res.clearCookie(config.auth.accessCookieName, { ...baseCookieOptions(), path: '/' });
  res.clearCookie(config.auth.refreshCookieName, {
    ...baseCookieOptions(),
    path: config.auth.refreshCookiePath,
  });
}
