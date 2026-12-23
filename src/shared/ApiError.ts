import httpStatus from 'http-status';

export class ApiError extends Error {
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }

  static badRequest(message = 'Bad request', details?: unknown) {
    return new ApiError(httpStatus.BAD_REQUEST, message, details);
  }
  static notFound(message = 'Not found') {
    return new ApiError(httpStatus.NOT_FOUND, message);
  }
  static unauthorized(message = 'Unauthorized') {
    return new ApiError(httpStatus.UNAUTHORIZED, message);
  }
  static forbidden(message = 'Forbidden') {
    return new ApiError(httpStatus.FORBIDDEN, message);
  }
  static conflict(message = 'Conflict') {
    return new ApiError(httpStatus.CONFLICT, message);
  }
  static internal(message = 'Internal server error') {
    return new ApiError(httpStatus.INTERNAL_SERVER_ERROR, message);
  }
}
