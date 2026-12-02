import { getClient, query } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { ActorType } from '../../types';
import { recordAuditLog } from '../../utils/audit';

export const MONTHLY_PRIZE_AMOUNT = 500;

export interface LeaderboardEntry {
  rank: number;
  citizenId: string;
  name: string;
  avatarUrl: string | null;
  isCurrentUser: boolean;
}

export interface ClaimableReward {
  id: string;
  rewardMonth: string;
  rank: number;
  prizeAmount: number;
  status: 'eligible' | 'claimed' | 'paid';
}

export interface CitizenLeaderboardResponse {
  month: string;
  prizeAmount: number;
  myRank: number | null;
  rankings: LeaderboardEntry[];
  claimableReward: ClaimableReward | null;
}

/**
 * Returns YYYY-MM strings for the current and previous calendar month in Asia/Kolkata.
 */
export function getKolkataMonthKeys(referenceDate = new Date()): {
  currentMonth: string;
  previousMonth: string;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  });
  const parts = formatter.formatToParts(referenceDate);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? 2026);
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? 1);

  const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonthNum = month === 1 ? 12 : month - 1;
  const previousMonth = `${prevYear}-${String(prevMonthNum).padStart(2, '0')}`;

  return { currentMonth, previousMonth };
}

/**
 * Strips any internal count fields so complaint totals are never exposed to citizens.
 */
export function sanitizeLeaderboardEntries(
  rows: Array<{ citizen_id: string; name: string; avatar_url: string | null; rank: number | string }>,
  currentCitizenId: string
): LeaderboardEntry[] {
  return rows.map((row) => ({
    rank: Number(row.rank),
    citizenId: row.citizen_id,
    name: row.name,
    avatarUrl: row.avatar_url,
    isCurrentUser: row.citizen_id === currentCitizenId,
  }));
}

async function finalizeMonthWinnerInternal(rewardMonth: string): Promise<string | null> {
  const existing = await query<{ citizen_id: string }>(
    `SELECT citizen_id FROM monthly_reward_claims WHERE reward_month = $1 LIMIT 1`,
    [rewardMonth]
  );
  if (existing.rows[0]) {
    return existing.rows[0].citizen_id;
  }

  const winnerRes = await query<{ citizen_id: string }>(
    `
      SELECT cit.id AS citizen_id
      FROM citizens cit
      JOIN complaints comp ON comp.citizen_id = cit.id
      WHERE cit.is_active = true
        AND comp.status IN ('completed', 'verified', 'closed')
        AND to_char((COALESCE(comp.resolved_at, comp.updated_at) AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM') = $1
      GROUP BY cit.id, cit.name
      ORDER BY COUNT(comp.id) DESC,
               MAX(COALESCE(comp.resolved_at, comp.updated_at)) ASC,
               cit.name ASC
      LIMIT 1
    `,
    [rewardMonth]
  );

  const winnerId = winnerRes.rows[0]?.citizen_id;
  if (!winnerId) {
    return null;
  }

  await query(
    `
      INSERT INTO monthly_reward_claims (citizen_id, reward_month, rank, prize_amount, status)
      VALUES ($1, $2, 1, $3, 'eligible')
      ON CONFLICT (reward_month) DO NOTHING
    `,
    [winnerId, rewardMonth, MONTHLY_PRIZE_AMOUNT]
  );

  return winnerId;
}

export async function getCitizenLeaderboard(
  citizenId: string
): Promise<CitizenLeaderboardResponse> {
  const { currentMonth, previousMonth } = getKolkataMonthKeys();

  await finalizeMonthWinnerInternal(previousMonth);

  const rankingsRes = await query<{
    citizen_id: string;
    name: string;
    avatar_url: string | null;
    rank: string;
  }>(
    `
      SELECT
        cit.id AS citizen_id,
        cit.name,
        cit.avatar_url,
        ROW_NUMBER() OVER (
          ORDER BY COUNT(comp.id) DESC,
                   MAX(COALESCE(comp.resolved_at, comp.updated_at)) ASC,
                   cit.name ASC
        )::text AS rank
      FROM citizens cit
      LEFT JOIN complaints comp
        ON comp.citizen_id = cit.id
       AND comp.status IN ('completed', 'verified', 'closed')
       AND to_char((COALESCE(comp.resolved_at, comp.updated_at) AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM') = $1
      WHERE cit.is_active = true
      GROUP BY cit.id, cit.name, cit.avatar_url
      ORDER BY COUNT(comp.id) DESC,
               MAX(COALESCE(comp.resolved_at, comp.updated_at)) ASC NULLS LAST,
               cit.name ASC
      LIMIT 200
    `,
    [currentMonth]
  );

  const rankings = sanitizeLeaderboardEntries(rankingsRes.rows, citizenId);
  const myEntry = rankings.find((entry) => entry.isCurrentUser);

  const claimRes = await query<{
    id: string;
    reward_month: string;
    rank: number;
    prize_amount: string;
    status: 'eligible' | 'claimed' | 'paid';
  }>(
    `
      SELECT id, reward_month, rank, prize_amount::text AS prize_amount, status
      FROM monthly_reward_claims
      WHERE citizen_id = $1 AND status = 'eligible'
      ORDER BY reward_month DESC
      LIMIT 1
    `,
    [citizenId]
  );

  const claimRow = claimRes.rows[0];
  const claimableReward: ClaimableReward | null = claimRow
    ? {
        id: claimRow.id,
        rewardMonth: claimRow.reward_month,
        rank: claimRow.rank,
        prizeAmount: Number(claimRow.prize_amount),
        status: claimRow.status,
      }
    : null;

  return {
    month: currentMonth,
    prizeAmount: MONTHLY_PRIZE_AMOUNT,
    myRank: myEntry?.rank ?? null,
    rankings,
    claimableReward,
  };
}

export async function claimMonthlyReward(
  citizenId: string,
  rewardMonth: string,
  payoutDetails: string,
  ipAddress?: string
): Promise<ClaimableReward> {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const updateRes = await client.query<{
      id: string;
      reward_month: string;
      rank: number;
      prize_amount: string;
      status: 'eligible' | 'claimed' | 'paid';
    }>(
      `
        UPDATE monthly_reward_claims
        SET status = 'claimed',
            payout_details = $3,
            claimed_at = NOW(),
            updated_at = NOW()
        WHERE citizen_id = $1
          AND reward_month = $2
          AND status = 'eligible'
        RETURNING id, reward_month, rank, prize_amount::text AS prize_amount, status
      `,
      [citizenId, rewardMonth, payoutDetails.trim()]
    );

    const claimed = updateRes.rows[0];
    if (!claimed) {
      throw new AppError(
        'No eligible Rank #1 reward found to claim for this month',
        404
      );
    }

    await recordAuditLog(client, {
      actorType: ActorType.CITIZEN,
      actorId: citizenId,
      action: 'leaderboard.reward_claimed',
      entityType: 'monthly_reward_claim',
      entityId: claimed.id,
      newData: { rewardMonth, prizeAmount: Number(claimed.prize_amount) },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
    return {
      id: claimed.id,
      rewardMonth: claimed.reward_month,
      rank: claimed.rank,
      prizeAmount: Number(claimed.prize_amount),
      status: claimed.status,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function finalizeMonthLeaderboard(
  adminId: string,
  rewardMonth?: string,
  ipAddress?: string
): Promise<{ rewardMonth: string; winnerCitizenId: string | null }> {
  const targetMonth = rewardMonth ?? getKolkataMonthKeys().previousMonth;
  const winnerCitizenId = await finalizeMonthWinnerInternal(targetMonth);

  const client = await getClient();
  try {
    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action: 'leaderboard.month_finalized',
      entityType: 'monthly_reward_claim',
      newData: { rewardMonth: targetMonth, winnerCitizenId },
      ipAddress: ipAddress ?? null,
    });
  } finally {
    client.release();
  }

  return { rewardMonth: targetMonth, winnerCitizenId };
}

export async function listMonthlyRewardClaims() {
  const res = await query<{
    id: string;
    citizen_id: string;
    citizen_name: string;
    citizen_email: string;
    reward_month: string;
    rank: number;
    prize_amount: string;
    status: string;
    payout_details: string | null;
    claimed_at: Date | null;
    paid_at: Date | null;
    created_at: Date;
  }>(
    `
      SELECT
        mrc.id,
        mrc.citizen_id,
        c.name AS citizen_name,
        c.email AS citizen_email,
        mrc.reward_month,
        mrc.rank,
        mrc.prize_amount::text AS prize_amount,
        mrc.status,
        mrc.payout_details,
        mrc.claimed_at,
        mrc.paid_at,
        mrc.created_at
      FROM monthly_reward_claims mrc
      JOIN citizens c ON c.id = mrc.citizen_id
      ORDER BY mrc.reward_month DESC, mrc.created_at DESC
    `
  );

  return res.rows.map((r) => ({
    id: r.id,
    citizenId: r.citizen_id,
    citizenName: r.citizen_name,
    citizenEmail: r.citizen_email,
    rewardMonth: r.reward_month,
    rank: r.rank,
    prizeAmount: Number(r.prize_amount),
    status: r.status,
    payoutDetails: r.payout_details,
    claimedAt: r.claimed_at,
    paidAt: r.paid_at,
    createdAt: r.created_at,
  }));
}

export async function markRewardClaimPaid(
  adminId: string,
  claimId: string,
  ipAddress?: string
) {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const res = await client.query<{ id: string; status: string }>(
      `
        UPDATE monthly_reward_claims
        SET status = 'paid', paid_at = NOW(), updated_at = NOW()
        WHERE id = $1 AND status IN ('eligible', 'claimed')
        RETURNING id, status
      `,
      [claimId]
    );
    if (!res.rows[0]) {
      throw new AppError('Reward claim not found or already paid', 404);
    }

    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action: 'leaderboard.reward_paid',
      entityType: 'monthly_reward_claim',
      entityId: claimId,
      newData: { status: 'paid' },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
    return res.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
