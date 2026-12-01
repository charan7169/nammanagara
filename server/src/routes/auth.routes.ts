import { Router } from 'express';
import { z } from 'zod';
import {
  staffLogin,
  googleAuth,
  citizenRegister,
  citizenLogin,
  getMe,
  logout,
} from '../controllers/auth.controller';
import { verifyToken } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { validate } from '../middleware/validate';

const router = Router();

const staffLoginSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
});

const googleAuthSchema = z
  .object({
    idToken: z.string().trim().min(1).optional(),
    credential: z.string().trim().min(1).optional(),
  })
  .refine((data) => Boolean(data.idToken || data.credential), {
    message: 'Google ID token is required',
    path: ['idToken'],
  });

/**
 * @route   POST /api/v1/auth/login
 * @desc    Staff login (super admins, zonal office users, drivers)
 * @access  Public
 */
router.post('/login', validate(staffLoginSchema), asyncHandler(staffLogin));

export const citizenRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  phone: z.string().trim().min(7).max(20).optional(),
});

export const citizenLoginSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
});

/**
 * @route   POST /api/v1/auth/google
 * @desc    Citizen authentication using Google OAuth ID token
 * @access  Public
 */
router.post('/google', validate(googleAuthSchema), asyncHandler(googleAuth));

/**
 * @route   POST /api/v1/auth/citizen/register
 * @desc    Citizen registration using email and password
 * @access  Public
 */
router.post(
  '/citizen/register',
  validate(citizenRegisterSchema),
  asyncHandler(citizenRegister)
);

/**
 * @route   POST /api/v1/auth/citizen/login
 * @desc    Citizen authentication using email and password
 * @access  Public
 */
router.post(
  '/citizen/login',
  validate(citizenLoginSchema),
  asyncHandler(citizenLogin)
);

/**
 * @route   GET /api/v1/auth/me
 * @desc    Get currently authenticated user's profile
 * @access  Private
 */
router.get('/me', verifyToken, asyncHandler(getMe));

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout current user session
 * @access  Public / Private
 */
router.post('/logout', asyncHandler(logout));

export default router;
