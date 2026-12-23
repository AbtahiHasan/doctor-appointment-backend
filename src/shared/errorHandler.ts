import httpStatus from 'http-status';
import type { NextFunction, Request, Response } from 'express';
import { ApiError } from './ApiError';

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(ApiError.notFound('Route not found'));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
  }

  // Prisma unique-constraint violation
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'P2002'
  ) {
    return res.status(httpStatus.CONFLICT).json({
      success: false,
      message: 'A record with this value already exists',
    });
  }

  console.error(err);
  return res
    .status(httpStatus.INTERNAL_SERVER_ERROR)
    .json({ success: false, message: 'Internal server error' });
}
