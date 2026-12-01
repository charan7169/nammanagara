-- ============================================================================
-- NAMMA NAGARA — Migration 006: Citizen Email/Password Authentication Support
-- ============================================================================
-- Adds nullable password_hash to citizens so residents can register and sign
-- in with email + password in addition to existing Google OAuth sign-in.
-- ============================================================================

ALTER TABLE citizens
  ADD COLUMN IF NOT EXISTS password_hash TEXT;
