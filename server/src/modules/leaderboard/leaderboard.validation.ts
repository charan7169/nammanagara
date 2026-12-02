import { z } from 'zod';

export const claimRewardSchema = z.object({
  rewardMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'rewardMonth must be in YYYY-MM format'),
  payoutDetails: z
    .string()
    .trim()
    .min(4, 'Please enter a valid UPI ID or payout contact (min 4 characters)')
    .max(200),
});

export const finalizeLeaderboardMonthSchema = z.object({
  rewardMonth: z
    .string()
    .trim()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'rewardMonth must be in YYYY-MM format')
    .optional(),
});
