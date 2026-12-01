import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { JwtPayload, UserRole } from '../types';
import { AppError } from './errorHandler';

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

const VALID_ROLES = new Set<string>(Object.values(UserRole));

/**
 * Extracts and verifies the Bearer JWT from the Authorization header
 * and attaches the decoded JwtPayload to req.user.
 */
export const verifyToken = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError('Authentication token is required', 401));
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    next(new AppError('Authentication token is required', 401));
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);

    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.userId !== 'string' ||
      typeof decoded.role !== 'string' ||
      !VALID_ROLES.has(decoded.role)
    ) {
      next(new AppError('Invalid authentication token payload', 401));
      return;
    }

    const payload: JwtPayload = {
      userId: decoded.userId,
      role: decoded.role as UserRole,
      ...(typeof decoded.zonalOfficeId === 'string'
        ? { zonalOfficeId: decoded.zonalOfficeId }
        : {}),
      ...(typeof decoded.iat === 'number' ? { iat: decoded.iat } : {}),
      ...(typeof decoded.exp === 'number' ? { exp: decoded.exp } : {}),
    };

    req.user = payload;
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      next(new AppError('Authentication token has expired', 401));
      return;
    }

    next(new AppError('Invalid authentication token', 401));
  }
};

/**
 * Middleware factory enforcing that the authenticated user holds one of the allowed roles.
 */
export const requireRole =
  (...roles: UserRole[]) =>
  (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          'Forbidden: you do not have permission to access this resource',
          403
        )
      );
      return;
    }

    next();
  };

const ZONAL_STAFF_ROLES = new Set<UserRole>([
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.VERIFIER,
]);

/**
 * Enforces strict zonal office data isolation for office staff endpoints.
 * Guarantees req.user holds an office role and a bound zonalOfficeId.
 */
export const requireZonalOffice = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  if (!req.user) {
    next(new AppError('Authentication required', 401));
    return;
  }

  if (!ZONAL_STAFF_ROLES.has(req.user.role)) {
    next(
      new AppError(
        'Forbidden: zonal office staff permissions required',
        403
      )
    );
    return;
  }

  if (!req.user.zonalOfficeId) {
    next(
      new AppError(
        'Forbidden: user account is not assigned to a zonal office',
        403
      )
    );
    return;
  }

  next();
};
