import { Request, Response, NextFunction } from 'express';
import { ZodSchema } from 'zod';
import { logger } from '../utils/logger';
import { error as errorResponse } from '../utils/response';

/**
 * Middleware factory that validates req.body against a Zod schema
 * and returns a 400 response with field-level errors on failure.
 */
export const validate =
  (schema: ZodSchema) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const formattedErrors = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));

      logger.warn('Request validation failed', {
        path: req.originalUrl,
        errors: formattedErrors,
      });
      errorResponse(res, 'Validation failed', 400, formattedErrors);
      return;
    }

    req.body = result.data;
    next();
  };
