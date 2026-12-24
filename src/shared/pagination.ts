import { z } from 'zod';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/** Spread into any list query schema; override `limit` where a different default is needed. */
export const paginationQueryFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
};

export function buildPaginationMeta({ page, limit, total }: Omit<PaginationMeta, 'totalPages'>): PaginationMeta {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export function getPaginationArgs(page: number, limit: number) {
  return { skip: (page - 1) * limit, take: limit };
}
