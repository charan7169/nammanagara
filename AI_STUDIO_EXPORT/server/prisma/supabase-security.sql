-- NAMMA NAGARA Supabase hardening — prepared, not yet applied.
-- The current application accesses PostgreSQL only through the Express server.
-- This script blocks direct Data API access by anon/authenticated roles while
-- retaining server-side access through the secure database connection.
-- Apply only after schema.sql has succeeded on the intended Supabase project.

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;

ALTER TABLE super_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE zonal_offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE office_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE citizens ENABLE ROW LEVEL SECURITY;
ALTER TABLE drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_area_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE location_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaint_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_sla ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE completion_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE incentive_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE driver_incentives ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- No public-table policies are created intentionally. The React client does
-- not access Supabase Data API directly; Express enforces all role and
-- ownership checks. Keep the Storage bucket private and create no browser
-- upload/download policies until the application uses Supabase Auth JWTs.
