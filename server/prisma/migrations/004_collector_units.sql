-- ============================================================================
-- NAMMA NAGARA — Migration 004: Collector Unit Architecture
-- ============================================================================
-- Introduces the Collector Unit operational entity combining a driver and
-- vehicle under one managed unit with full assignment history, area mapping,
-- strict single-active-assignment constraints, and Supabase RLS hardening.
-- ============================================================================

-- 1. collector_units table
CREATE TABLE IF NOT EXISTS collector_units (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zonal_office_id UUID NOT NULL REFERENCES zonal_offices(id) ON DELETE RESTRICT,
    unit_code VARCHAR(30) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    current_driver_id UUID REFERENCES drivers(id) ON DELETE RESTRICT,
    current_vehicle_id UUID REFERENCES vehicles(id) ON DELETE RESTRICT,
    duty_status driver_status_enum NOT NULL DEFAULT 'off_duty',
    is_available BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_collector_units_zonal_office_id
    ON collector_units (zonal_office_id);

CREATE INDEX IF NOT EXISTS idx_collector_units_availability
    ON collector_units (zonal_office_id, is_active, is_available, duty_status);

-- Enforce that no driver or vehicle can belong to multiple active units at once
CREATE UNIQUE INDEX IF NOT EXISTS uq_collector_units_active_driver
    ON collector_units (current_driver_id)
    WHERE current_driver_id IS NOT NULL AND is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_collector_units_active_vehicle
    ON collector_units (current_vehicle_id)
    WHERE current_vehicle_id IS NOT NULL AND is_active = true;

DROP TRIGGER IF EXISTS trg_collector_units_updated_at ON collector_units;
CREATE TRIGGER trg_collector_units_updated_at
    BEFORE UPDATE ON collector_units
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

-- 2. Historical driver assignments for each Collector Unit
CREATE TABLE IF NOT EXISTS collector_unit_driver_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    collector_unit_id UUID NOT NULL REFERENCES collector_units(id) ON DELETE CASCADE,
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE RESTRICT,
    assigned_by_type actor_type_enum NOT NULL DEFAULT 'office_user',
    assigned_by_id UUID,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    unassigned_at TIMESTAMPTZ,
    unassignment_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_cu_driver_hist_unit_id
    ON collector_unit_driver_history (collector_unit_id, assigned_at DESC);

CREATE INDEX IF NOT EXISTS idx_cu_driver_hist_driver_id
    ON collector_unit_driver_history (driver_id, assigned_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cu_driver_hist_one_active_per_unit
    ON collector_unit_driver_history (collector_unit_id)
    WHERE unassigned_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cu_driver_hist_one_active_per_driver
    ON collector_unit_driver_history (driver_id)
    WHERE unassigned_at IS NULL;

-- 3. Historical vehicle assignments for each Collector Unit
CREATE TABLE IF NOT EXISTS collector_unit_vehicle_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    collector_unit_id UUID NOT NULL REFERENCES collector_units(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
    assigned_by_type actor_type_enum NOT NULL DEFAULT 'office_user',
    assigned_by_id UUID,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    unassigned_at TIMESTAMPTZ,
    unassignment_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_cu_vehicle_hist_unit_id
    ON collector_unit_vehicle_history (collector_unit_id, assigned_at DESC);

CREATE INDEX IF NOT EXISTS idx_cu_vehicle_hist_vehicle_id
    ON collector_unit_vehicle_history (vehicle_id, assigned_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cu_vehicle_hist_one_active_per_unit
    ON collector_unit_vehicle_history (collector_unit_id)
    WHERE unassigned_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_cu_vehicle_hist_one_active_per_vehicle
    ON collector_unit_vehicle_history (vehicle_id)
    WHERE unassigned_at IS NULL;

-- 4. Authorized collection areas for each Collector Unit
CREATE TABLE IF NOT EXISTS collector_unit_area_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    collector_unit_id UUID NOT NULL REFERENCES collector_units(id) ON DELETE CASCADE,
    collection_area_id UUID NOT NULL REFERENCES collection_areas(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    unassigned_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_cu_area_unit_id
    ON collector_unit_area_assignments (collector_unit_id);

CREATE INDEX IF NOT EXISTS idx_cu_area_area_id
    ON collector_unit_area_assignments (collection_area_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cu_area_active
    ON collector_unit_area_assignments (collector_unit_id, collection_area_id)
    WHERE unassigned_at IS NULL;

-- 5. Additive nullable collector_unit_id links on existing operational tables
ALTER TABLE collection_tasks
    ADD COLUMN IF NOT EXISTS collector_unit_id UUID REFERENCES collector_units(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_collection_tasks_collector_unit_id
    ON collection_tasks (collector_unit_id);

ALTER TABLE task_assignments
    ADD COLUMN IF NOT EXISTS collector_unit_id UUID REFERENCES collector_units(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_task_assignments_collector_unit_id
    ON task_assignments (collector_unit_id);

ALTER TABLE location_sessions
    ADD COLUMN IF NOT EXISTS collector_unit_id UUID REFERENCES collector_units(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_location_sessions_collector_unit_id
    ON location_sessions (collector_unit_id);

ALTER TABLE driver_locations
    ADD COLUMN IF NOT EXISTS collector_unit_id UUID REFERENCES collector_units(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_driver_locations_collector_unit_id
    ON driver_locations (collector_unit_id);

ALTER TABLE driver_status_history
    ADD COLUMN IF NOT EXISTS collector_unit_id UUID REFERENCES collector_units(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS idx_driver_status_history_collector_unit_id
    ON driver_status_history (collector_unit_id);

-- 6. Supabase Data API & RLS hardening for new tables
REVOKE ALL ON collector_units,
    collector_unit_driver_history,
    collector_unit_vehicle_history,
    collector_unit_area_assignments
FROM anon, authenticated;

ALTER TABLE collector_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE collector_unit_driver_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE collector_unit_vehicle_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE collector_unit_area_assignments ENABLE ROW LEVEL SECURITY;
