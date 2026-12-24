import httpStatus from 'http-status';
import type { Response } from 'express';
import { buildPaginationMeta, type PaginatedResult } from './pagination';

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode: number = httpStatus.OK,
  message = 'OK',
  meta?: unknown,
): Response {
  return res
    .status(statusCode)
    .json({ success: true, message, data, ...(meta !== undefined ? { meta } : {}) });
}

export function sendPaginated<T>(
  res: Response,
  result: PaginatedResult<T>,
  message = 'OK',
): Response {
  return sendSuccess(res, result.items, httpStatus.OK, message, buildPaginationMeta(result));
}
