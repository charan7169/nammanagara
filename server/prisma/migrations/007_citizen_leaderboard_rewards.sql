-- Migration 007: Citizen Monthly Responsibility Leaderboard & Rank #1 Cash Prize Claims

CREATE TABLE IF NOT EXISTS monthly_reward_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    citizen_id UUID NOT NULL REFERENCES citizens(id) ON DELETE CASCADE,
    reward_month VARCHAR(7) NOT NULL, -- YYYY-MM (Asia/Kolkata)
    rank INT NOT NULL DEFAULT 1 CHECK (rank = 1),
    prize_amount NUMERIC(10, 2) NOT NULL DEFAULT 500.00 CHECK (prize_amount > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'eligible' CHECK (status IN ('eligible', 'claimed', 'paid')),
    payout_details TEXT,
    claimed_at TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_monthly_reward_claims_month_citizen UNIQUE (reward_month, citizen_id),
    CONSTRAINT uq_monthly_reward_claims_one_winner_per_month UNIQUE (reward_month)
);

CREATE INDEX IF NOT EXISTS idx_monthly_reward_claims_citizen_status
    ON monthly_reward_claims (citizen_id, status);
