import httpStatus from 'http-status';
import type { Response } from 'express';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode: number = httpStatus.OK,
  message = 'OK',
): Response {
  return res.status(statusCode).json({ success: true, message, data });
}
