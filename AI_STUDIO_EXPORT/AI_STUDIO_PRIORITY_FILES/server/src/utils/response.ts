import { Response } from 'express';
import { ApiResponse, PaginatedResponse, PaginationMeta } from '../types';

/**
 * Sends a standardized JSON success response.
 */
export function success<T = unknown>(
  res: Response,
  data?: T,
  message = 'Success',
  statusCode = 200
): Response<ApiResponse<T>> {
  const payload: ApiResponse<T> = {
    success: true,
    message,
    ...(data !== undefined ? { data } : {}),
  };

  return res.status(statusCode).json(payload);
}

/**
 * Sends a standardized JSON error response.
 */
export function error(
  res: Response,
  message = 'Internal server error',
  statusCode = 500,
  errors?: unknown
): Response<ApiResponse<never>> {
  const payload: ApiResponse<never> = {
    success: false,
    message,
    ...(errors !== undefined ? { errors } : {}),
  };

  return res.status(statusCode).json(payload);
}

/**
 * Sends a standardized paginated JSON response with pagination metadata.
 */
export function paginated<T = unknown>(
  res: Response,
  data: T[],
  total: number,
  page: number,
  limit: number,
  message = 'Success',
  statusCode = 200
): Response<PaginatedResponse<T>> {
  const safeLimit = Math.max(1, limit);
  const safePage = Math.max(1, page);
  const totalPages = Math.ceil(total / safeLimit);

  const pagination: PaginationMeta = {
    total,
    page: safePage,
    limit: safeLimit,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };

  return res.status(statusCode).json({
    success: true,
    message,
    data,
    pagination,
  });
}
