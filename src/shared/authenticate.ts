import type { user_role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { ApiError } from './ApiError';

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const bearer = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  // Bearer is the primary transport; the cookie fallback keeps sessions from
  // the previous cookie-based flow working until they expire.
  const token =
    bearer || (req.cookies?.[config.auth.accessCookieName] as string | undefined);
  if (!token) {
    return next(ApiError.unauthorized('Authentication required'));
  }

  try {
    const payload = jwt.verify(token, config.auth.accessSecret) as jwt.JwtPayload;
    if (!payload.sub) {
      return next(ApiError.unauthorized('Invalid access token'));
    }
    req.user = { id: payload.sub, role: payload.role as user_role };
    next();
  } catch {
    next(ApiError.unauthorized('Invalid or expired access token'));
  }
}

export function requireRole(...roles: user_role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required'));
    }
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden('Insufficient permissions'));
    }
    next();
  };
}
