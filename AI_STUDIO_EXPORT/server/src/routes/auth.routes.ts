import { Router } from 'express';
import { z } from 'zod';
import {
  staffLogin,
  googleAuth,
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

/**
 * @route   POST /api/v1/auth/google
 * @desc    Citizen authentication using Google OAuth ID token
 * @access  Public
 */
router.post('/google', validate(googleAuthSchema), asyncHandler(googleAuth));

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
