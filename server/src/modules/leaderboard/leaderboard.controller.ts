import { Request, Response } from 'express';
import { AppError } from '../../middleware/errorHandler';
import { success } from '../../utils/response';
import {
  claimMonthlyReward,
  finalizeMonthLeaderboard,
  getCitizenLeaderboard,
  listMonthlyRewardClaims,
  markRewardClaimPaid,
} from './leaderboard.service';
import {
  claimRewardSchema,
  finalizeLeaderboardMonthSchema,
} from './leaderboard.validation';

function getUserId(req: Request): string {
  if (!req.user?.userId) {
    throw new AppError('Authentication required', 401);
  }
  return req.user.userId;
}

export async function getCitizenLeaderboardHandler(
  req: Request,
  res: Response
): Promise<void> {
  const leaderboard = await getCitizenLeaderboard(getUserId(req));
  success(res, leaderboard, 'Citizen leaderboard retrieved');
}

export async function claimMonthlyRewardHandler(
  req: Request,
  res: Response
): Promise<void> {
  const payload = claimRewardSchema.parse(req.body);
  const claim = await claimMonthlyReward(
    getUserId(req),
    payload.rewardMonth,
    payload.payoutDetails,
    req.ip
  );
  success(res, { claim }, 'Monthly cash prize claimed successfully');
}

export async function listRewardClaimsAdminHandler(
  _req: Request,
  res: Response
): Promise<void> {
  const claims = await listMonthlyRewardClaims();
  success(res, { claims }, 'Monthly reward claims retrieved');
}

export async function finalizeLeaderboardAdminHandler(
  req: Request,
  res: Response
): Promise<void> {
  const payload = finalizeLeaderboardMonthSchema.parse(req.body ?? {});
  const result = await finalizeMonthLeaderboard(
    getUserId(req),
    payload.rewardMonth,
    req.ip
  );
  success(res, result, 'Monthly leaderboard finalized');
}

export async function markRewardClaimPaidAdminHandler(
  req: Request,
  res: Response
): Promise<void> {
  const claim = await markRewardClaimPaid(
    getUserId(req),
    req.params.claimId,
    req.ip
  );
  success(res, { claim }, 'Monthly reward marked as paid');
}
