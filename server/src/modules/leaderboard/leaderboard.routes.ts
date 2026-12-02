import { Router } from 'express';
import { requireRole, verifyToken } from '../../middleware/auth';
import { asyncHandler } from '../../middleware/errorHandler';
import { UserRole } from '../../types';
import {
  claimMonthlyRewardHandler,
  getCitizenLeaderboardHandler,
} from './leaderboard.controller';

const router = Router();

router.use(verifyToken, requireRole(UserRole.CITIZEN));

router.get('/', asyncHandler(getCitizenLeaderboardHandler));
router.post('/claim', asyncHandler(claimMonthlyRewardHandler));

export default router;
