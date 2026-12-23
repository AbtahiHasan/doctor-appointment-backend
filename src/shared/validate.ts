import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ApiError } from './ApiError';

type Source = 'body' | 'query' | 'params';

export function validate(schema: ZodType, source: Source = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      return next(
        ApiError.badRequest('Validation failed', result.error.issues),
      );
    }
    if (source === 'query') {
      // Express 5 exposes `req.query` as a getter-only accessor.
      Object.defineProperty(req, 'query', {
        value: result.data,
        configurable: true,
      });
    } else {
      req[source] = result.data;
    }
    next();
  };
}
