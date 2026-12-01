import { Request, Response } from 'express';
import { AppError } from '../middleware/errorHandler';
import * as authService from '../services/auth.service';
import { UserRole } from '../types';
import { logger } from '../utils/logger';
import { success } from '../utils/response';

interface StaffLoginBody {
  email: string;
  password: string;
}

interface GoogleAuthBody {
  idToken?: string;
  credential?: string;
}

/**
 * Authenticates staff users (super_admins, office_users, drivers) via email and password.
 */
export async function staffLogin(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as StaffLoginBody;

  const staff = await authService.findStaffByEmail(email);
  if (!staff) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!staff.isActive) {
    throw new AppError(
      'Your account has been deactivated. Please contact your administrator.',
      403
    );
  }

  const isPasswordValid = await authService.verifyPassword(
    staff.passwordHash,
    password
  );
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = authService.generateToken({
    userId: staff.id,
    role: staff.role,
    ...(staff.zonalOfficeId ? { zonalOfficeId: staff.zonalOfficeId } : {}),
  });

  const { passwordHash: _passwordHash, ...user } = staff;

  logger.info('Staff user logged in', {
    userId: staff.id,
    role: staff.role,
  });

  success(res, { token, user }, 'Login successful');
}

/**
 * Authenticates citizens via Google OAuth ID token and upserts their profile.
 */
export async function googleAuth(req: Request, res: Response): Promise<void> {
  const { idToken, credential } = req.body as GoogleAuthBody;
  const googleToken = idToken ?? credential;

  if (!googleToken) {
    throw new AppError('Google ID token is required', 400);
  }

  const googleProfile = await authService.verifyGoogleIdToken(googleToken);
  const citizen = await authService.upsertCitizen(googleProfile);

  if (!citizen.isActive) {
    throw new AppError(
      'Your account has been deactivated. Please contact support.',
      403
    );
  }

  const token = authService.generateToken({
    userId: citizen.id,
    role: UserRole.CITIZEN,
  });

  logger.info('Citizen authenticated via Google', {
    userId: citizen.id,
  });

  success(
    res,
    {
      token,
      user: {
        ...citizen,
        role: UserRole.CITIZEN,
      },
    },
    'Google authentication successful'
  );
}

interface CitizenRegisterBody {
  name: string;
  email: string;
  password: string;
  phone?: string;
}

interface CitizenLoginBody {
  email: string;
  password: string;
}

/**
 * Registers a citizen account with email and password.
 */
export async function citizenRegister(req: Request, res: Response): Promise<void> {
  const { name, email, password, phone } = req.body as CitizenRegisterBody;

  const citizen = await authService.registerCitizenWithEmail({
    name,
    email,
    password,
    phone,
  });

  const token = authService.generateToken({
    userId: citizen.id,
    role: UserRole.CITIZEN,
  });

  logger.info('Citizen registered via email', {
    userId: citizen.id,
  });

  success(
    res,
    {
      token,
      user: {
        ...citizen,
        role: UserRole.CITIZEN,
      },
    },
    'Citizen registration successful',
    201
  );
}

/**
 * Authenticates a citizen account via email and password.
 */
export async function citizenLogin(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as CitizenLoginBody;

  const citizen = await authService.loginCitizenWithEmail(email, password);

  const token = authService.generateToken({
    userId: citizen.id,
    role: UserRole.CITIZEN,
  });

  logger.info('Citizen logged in via email', {
    userId: citizen.id,
  });

  success(
    res,
    {
      token,
      user: {
        ...citizen,
        role: UserRole.CITIZEN,
      },
    },
    'Login successful'
  );
}

/**
 * Returns the authenticated user's full profile from the database based on their role.
 */
export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }

  const profile = await authService.getUserProfile(
    req.user.userId,
    req.user.role
  );

  if (!profile) {
    throw new AppError('User profile not found', 404);
  }

  if (!profile.isActive) {
    throw new AppError('User account is deactivated', 403);
  }

  success(res, { user: profile }, 'User profile retrieved successfully');
}

/**
 * Handles logout for stateless JWT sessions.
 */
export async function logout(req: Request, res: Response): Promise<void> {
  if (req.user) {
    logger.info('User logged out', {
      userId: req.user.userId,
      role: req.user.role,
    });
  }

  success(res, null, 'Logged out successfully');
}
