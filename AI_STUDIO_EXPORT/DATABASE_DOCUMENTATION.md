# NAMMA NAGARA — Database Documentation

- **DBMS:** PostgreSQL `17.12` + PostGIS `3.3` (hosted on Supabase)
- **Driver:** `pg` `8.12.0` (`server/src/config/database.ts`, TLS via `DB_SSL=true`)
- **Total Public Tables:** `29`

---

## 1. Schema & Migrations

1. **`server/prisma/schema.sql`** (25 core tables):
   - **Identity & Zones:** `super_admins`, `zonal_offices`, `office_users`, `citizens`, `drivers`, `vehicles`, `collection_areas`, `driver_area_assignments`
   - **Duty & Telemetry:** `driver_shifts`, `driver_attendance`, `driver_status_history`, `location_sessions`, `driver_locations`
   - **Complaints & Tasks:** `complaints`, `complaint_photos`, `collection_tasks`, `task_assignments`, `task_status_history`, `task_sla`, `task_evidence`, `completion_verifications`
   - **Incentives, Alerts & Audit:** `incentive_rules`, `driver_incentives`, `notifications`, `audit_logs`
2. **`server/prisma/migrations/004_collector_units.sql`** (4 tables + indexes):
   - `collector_units` (pairs 1 active `driver_id` + 1 active `vehicle_id` per unit)
   - `collector_unit_driver_history`
   - `collector_unit_vehicle_history`
   - `collector_unit_area_assignments`
   - Adds `collector_unit_id` indexes on `collection_tasks`, `task_assignments`, `location_sessions`, `driver_locations`, `driver_status_history`.
3. **`server/prisma/migrations/005_task_allocation_constraints.sql`**:
   - Enforces database-level uniqueness/constraints preventing duplicate active task allocations.
4. **`server/prisma/supabase-security.sql`**:
   - Enables Row Level Security (RLS) and defines `25` policies across application tables.

---

## 2. Key Relationships

- `zonal_offices` (1) → (N) `office_users`, `collection_areas`, `collector_units`, `complaints`
- `collector_units` (1) → (1 active) `drivers` + (1 active) `vehicles`, with (N) historical records in `collector_unit_driver_history` & `collector_unit_vehicle_history`
- `collector_units` (M) ↔ (N) `collection_areas` via `collector_unit_area_assignments`
- `citizens` (1) → (N) `complaints` → (N) `complaint_photos`
- `complaints` (1) → (N) `collection_tasks` → `task_assignments`, `task_status_history`, `task_evidence`, `task_sla`, `completion_verifications`
- `drivers` / `collector_units` (1) → (N) `location_sessions` → (N) `driver_locations`

---

## 3. Functions & Triggers

- `set_updated_at()` — Auto-updates `updated_at` across `super_admins`, `zonal_offices`, `office_users`, `citizens`, `drivers`, `vehicles`, `collection_areas`, `complaints`, `collection_tasks`, `collector_units`.
- `generate_complaint_number()` (`trg_complaints_generate_number`) — Generates unique human-readable complaint numbers on `complaints` insert.

---

## 4. Security Note

- Never commit `server/.env` or `DATABASE_URL` with live credentials.
- `server/scripts/initialize-db.js` (`npm run migrate`) is for initializing **empty** development databases only.
