-- ============================================================================
-- NAMMA NAGARA — Migration 005: Task Allocation & Duty Constraints
-- ============================================================================
-- Prevents duplicate active collection_tasks for the same complaint and
-- duplicate active location_sessions for the same driver at the DB level.
-- ============================================================================

DROP INDEX IF EXISTS uq_collection_tasks_one_active_per_complaint;
CREATE UNIQUE INDEX uq_collection_tasks_one_active_per_complaint
    ON collection_tasks (complaint_id)
    WHERE status IN ('pending', 'assigned', 'en_route', 'arrived', 'in_progress');

CREATE UNIQUE INDEX IF NOT EXISTS uq_location_sessions_one_active_per_driver
    ON location_sessions (driver_id)
    WHERE is_active = true;
