import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { MulterError } from 'multer';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { error as errorResponse } from '../utils/response';
import { ComplaintValidationError } from '../modules/complaints/complaint.errors';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;
  public readonly errors?: unknown;

  constructor(
    message: string,
    statusCode = 500,
    isOperational = true,
    errors?: unknown
  ) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.errors = errors;

    Object.setPrototypeOf(this, AppError.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

export type AsyncRouteHandler = (
  req: Request,
  res: Response,
  next: NextFunction
) => Promise<unknown> | unknown;

/**
 * Wraps an async Express route handler so rejected promises are forwarded to next().
 */
export const asyncHandler =
  (fn: AsyncRouteHandler) =>
  (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

/**
 * Handles unmatched routes with a standardized 404 JSON response.
 */
export const notFoundHandler = (
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  errorResponse(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
};

interface PostgresError extends Error {
  code?: string;
  detail?: string;
  constraint?: string;
}

/**
 * Global Express error-handling middleware.
 */
export const globalErrorHandler = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (res.headersSent) {
    return;
  }

  // Known operational AppError
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, {
        statusCode: err.statusCode,
        path: req.originalUrl,
        method: req.method,
        stack: err.stack,
      });
    } else {
      logger.warn(err.message, {
        statusCode: err.statusCode,
        path: req.originalUrl,
        method: req.method,
      });
    }

    errorResponse(res, err.message, err.statusCode, err.errors);
    return;
  }

  if (err instanceof ComplaintValidationError) {
    errorResponse(res, err.message, 400);
    return;
  }

  // Zod validation error
  if (err instanceof ZodError) {
    const formatted = err.issues.map((issue) => ({
      field: issue.path.join('.') || 'body',
      message: issue.message,
    }));
    logger.warn('Validation error', { path: req.originalUrl, errors: formatted });
    errorResponse(res, 'Validation failed', 400, formatted);
    return;
  }

  // Multer file upload error
  if (err instanceof MulterError) {
    logger.warn('File upload error', { code: err.code, message: err.message });
    errorResponse(res, err.message, 400);
    return;
  }

  // Malformed JSON payload from express.json()
  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    logger.warn('Malformed JSON body', { path: req.originalUrl });
    errorResponse(res, 'Invalid JSON payload in request body', 400);
    return;
  }

  // JWT errors
  if (err.name === 'TokenExpiredError') {
    errorResponse(res, 'Authentication token has expired', 401);
    return;
  }
  if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
    errorResponse(res, 'Invalid authentication token', 401);
    return;
  }

  // PostgreSQL error codes
  const pgErr = err as PostgresError;
  if (pgErr.code) {
    switch (pgErr.code) {
      case '23505':
        logger.warn('Database unique constraint violation', {
          constraint: pgErr.constraint,
          path: req.originalUrl,
        });
        errorResponse(res, 'A record with these details already exists', 409);
        return;
      case '23503':
        logger.warn('Database foreign key violation', {
          constraint: pgErr.constraint,
          path: req.originalUrl,
        });
        errorResponse(res, 'Referenced resource does not exist', 400);
        return;
      case '23502':
        logger.warn('Database not-null violation', { path: req.originalUrl });
        errorResponse(res, 'Missing required database field', 400);
        return;
      case '22P02':
        logger.warn('Invalid database input syntax', { path: req.originalUrl });
        errorResponse(res, 'Invalid identifier or input format', 400);
        return;
      default:
        break;
    }
  }

  // Unhandled programming or unexpected errors
  logger.error('Unhandled server error', {
    message: err.message,
    path: req.originalUrl,
    method: req.method,
    stack: err.stack,
  });

  const message = env.isProduction
    ? 'Internal server error'
    : err.message || 'Internal server error';

  errorResponse(res, message, 500);
};
