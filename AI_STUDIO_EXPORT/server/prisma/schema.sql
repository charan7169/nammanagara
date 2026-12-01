-- ============================================================================
-- NAMMA NAGARA — PostgreSQL + PostGIS Database Schema
-- ============================================================================
-- Complete production-quality DDL for waste management, complaint tracking,
-- spatial routing, fleet/driver operations, SLA enforcement, verification,
-- incentives, notifications, and audit logging.
-- ============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 2. Enumerated Types (created before tables)
-- ============================================================================

CREATE TYPE office_user_role AS ENUM (
    'manager',
    'operator',
    'verifier'
);

CREATE TYPE vehicle_type_enum AS ENUM (
    'auto',
    'mini_truck',
    'compactor',
    'tipper'
);

CREATE TYPE shift_type_enum AS ENUM (
    'morning',
    'afternoon',
    'evening'
);

CREATE TYPE attendance_status AS ENUM (
    'present',
    'absent',
    'late',
    'half_day'
);

CREATE TYPE driver_status_enum AS ENUM (
    'off_duty',
    'available',
    'en_route',
    'collecting',
    'returning',
    'break'
);

CREATE TYPE waste_category_enum AS ENUM (
    'mixed',
    'organic',
    'dry',
    'hazardous',
    'construction',
    'e_waste',
    'bulk'
);

CREATE TYPE priority_enum AS ENUM (
    'low',
    'medium',
    'high',
    'urgent'
);

CREATE TYPE complaint_status_enum AS ENUM (
    'submitted',
    'assigned',
    'driver_en_route',
    'collecting',
    'completed',
    'awaiting_verification',
    'verified',
    'disputed',
    'reopened',
    'closed'
);

CREATE TYPE photo_type_enum AS ENUM (
    'original',
    'completion',
    'dispute',
    'verification'
);

CREATE TYPE actor_type_enum AS ENUM (
    'citizen',
    'driver',
    'office_user',
    'super_admin',
    'system'
);

CREATE TYPE task_status_enum AS ENUM (
    'pending',
    'assigned',
    'en_route',
    'arrived',
    'in_progress',
    'completed',
    'failed',
    'cancelled'
);

CREATE TYPE assignment_type AS ENUM (
    'system',
    'manual'
);

CREATE TYPE evidence_type_enum AS ENUM (
    'before_photo',
    'after_photo',
    'location_proof'
);

CREATE TYPE verification_decision AS ENUM (
    'accepted',
    'disputed',
    'auto_accepted'
);

CREATE TYPE officer_decision_enum AS ENUM (
    'accept_completion',
    'reopen',
    'needs_inspection'
);

CREATE TYPE incentive_status AS ENUM (
    'pending',
    'confirmed',
    'revoked'
);

CREATE TYPE incentive_condition AS ENUM (
    'timely_completion',
    'high_rating',
    'streak',
    'volume',
    'zero_disputes'
);

CREATE TYPE notification_type AS ENUM (
    'complaint_update',
    'task_assigned',
    'sla_warning',
    'verification_needed',
    'system'
);

-- ============================================================================
-- 3. Sequences & Trigger Functions
-- ============================================================================

-- Sequential counter used to generate NN-YYYY-NNNNN complaint numbers
CREATE SEQUENCE IF NOT EXISTS complaint_number_seq
    START WITH 1
    INCREMENT BY 1
    NO MAXVALUE
    CACHE 1;

-- Automatically update updated_at timestamp on row modification
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Auto-generate complaint_number in NN-YYYY-NNNNN format when omitted/empty
CREATE OR REPLACE FUNCTION generate_complaint_number()
RETURNS TRIGGER AS $$
DECLARE
    year_part TEXT;
    seq_val BIGINT;
    seq_part TEXT;
BEGIN
    IF NEW.complaint_number IS NULL OR BTRIM(NEW.complaint_number) = '' THEN
        year_part := TO_CHAR(COALESCE(NEW.created_at, NOW()) AT TIME ZONE 'Asia/Kolkata', 'YYYY');
        seq_val := nextval('complaint_number_seq');
        IF seq_val < 100000 THEN
            seq_part := LPAD(seq_val::TEXT, 5, '0');
        ELSE
            seq_part := seq_val::TEXT;
        END IF;
        NEW.complaint_number := 'NN-' || year_part || '-' || seq_part;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 4. Tables (ordered by foreign key dependencies)
-- ============================================================================

-- 1. super_admins
CREATE TABLE super_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. zonal_offices
CREATE TABLE zonal_offices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    code VARCHAR(30) NOT NULL UNIQUE,
    address TEXT NOT NULL,
    city VARCHAR(100) NOT NULL DEFAULT 'Bengaluru',
    state VARCHAR(100) NOT NULL DEFAULT 'Karnataka',
    phone VARCHAR(20),
    email VARCHAR(255) UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT true,
    jurisdiction_polygon GEOGRAPHY(POLYGON, 4326),
    created_by UUID NOT NULL REFERENCES super_admins(id) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. office_users
CREATE TABLE office_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zonal_office_id UUID NOT NULL REFERENCES zonal_offices(id) ON DELETE RESTRICT,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role office_user_role NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. citizens
CREATE TABLE citizens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    google_id VARCHAR(255) UNIQUE,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    phone VARCHAR(20),
    avatar_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. drivers
CREATE TABLE drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zonal_office_id UUID NOT NULL REFERENCES zonal_offices(id) ON DELETE RESTRICT,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL UNIQUE,
    email VARCHAR(255),
    license_number VARCHAR(50),
    password_hash TEXT NOT NULL,
    avatar_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    rating NUMERIC(3, 2) NOT NULL DEFAULT 5.00 CHECK (rating >= 0.00 AND rating <= 5.00),
    total_collections INT NOT NULL DEFAULT 0 CHECK (total_collections >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. vehicles
CREATE TABLE vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zonal_office_id UUID NOT NULL REFERENCES zonal_offices(id) ON DELETE RESTRICT,
    registration_number VARCHAR(30) NOT NULL UNIQUE,
    vehicle_type vehicle_type_enum NOT NULL,
    capacity_kg NUMERIC(10, 2) CHECK (capacity_kg > 0),
    is_available BOOLEAN NOT NULL DEFAULT true,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. collection_areas
CREATE TABLE collection_areas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    zonal_office_id UUID NOT NULL REFERENCES zonal_offices(id) ON DELETE RESTRICT,
    name VARCHAR(150) NOT NULL,
    code VARCHAR(30) NOT NULL UNIQUE,
    boundary GEOGRAPHY(POLYGON, 4326),
    ward_number VARCHAR(20),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. driver_area_assignments
CREATE TABLE driver_area_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    collection_area_id UUID NOT NULL REFERENCES collection_areas(id) ON DELETE RESTRICT,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    unassigned_at TIMESTAMPTZ
);

-- 9. driver_shifts
CREATE TABLE driver_shifts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    shift_type shift_type_enum NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    days_of_week INTEGER[] NOT NULL DEFAULT '{1,2,3,4,5,6}'
        CHECK (days_of_week <@ ARRAY[0, 1, 2, 3, 4, 5, 6, 7]),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. driver_attendance
CREATE TABLE driver_attendance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    shift_id UUID NOT NULL REFERENCES driver_shifts(id) ON DELETE RESTRICT,
    date DATE NOT NULL,
    check_in TIMESTAMPTZ,
    check_out TIMESTAMPTZ,
    status attendance_status NOT NULL,
    CONSTRAINT uq_driver_attendance_driver_shift_date UNIQUE (driver_id, shift_id, date)
);

-- 11. driver_status_history
CREATE TABLE driver_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    status driver_status_enum NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    location GEOGRAPHY(POINT, 4326)
);

-- 12 (dependency parent for driver_locations). location_sessions
CREATE TABLE location_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT true
);

-- 13. driver_locations
CREATE TABLE driver_locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    session_id UUID NOT NULL REFERENCES location_sessions(id) ON DELETE CASCADE,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    accuracy FLOAT CHECK (accuracy IS NULL OR accuracy >= 0),
    speed FLOAT CHECK (speed IS NULL OR speed >= 0),
    heading FLOAT CHECK (heading IS NULL OR (heading >= 0 AND heading <= 360)),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. complaints
CREATE TABLE complaints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_number VARCHAR(20) NOT NULL UNIQUE,
    citizen_id UUID NOT NULL REFERENCES citizens(id) ON DELETE RESTRICT,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    address TEXT,
    landmark TEXT,
    collection_area_id UUID REFERENCES collection_areas(id) ON DELETE RESTRICT,
    zonal_office_id UUID REFERENCES zonal_offices(id) ON DELETE RESTRICT,
    waste_category waste_category_enum NOT NULL,
    description TEXT,
    priority priority_enum NOT NULL DEFAULT 'medium',
    status complaint_status_enum NOT NULL DEFAULT 'submitted',
    is_duplicate BOOLEAN NOT NULL DEFAULT false,
    duplicate_of UUID REFERENCES complaints(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    CONSTRAINT chk_complaints_not_self_duplicate
        CHECK (duplicate_of IS NULL OR duplicate_of <> id)
);

-- 15. complaint_photos
CREATE TABLE complaint_photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    photo_url TEXT NOT NULL,
    photo_type photo_type_enum NOT NULL,
    uploaded_by_type actor_type_enum NOT NULL,
    uploaded_by_id UUID,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. collection_tasks
CREATE TABLE collection_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE RESTRICT,
    zonal_office_id UUID NOT NULL REFERENCES zonal_offices(id) ON DELETE RESTRICT,
    assigned_driver_id UUID REFERENCES drivers(id) ON DELETE RESTRICT,
    assigned_vehicle_id UUID REFERENCES vehicles(id) ON DELETE RESTRICT,
    priority_score INT NOT NULL DEFAULT 50 CHECK (priority_score >= 0),
    estimated_duration_minutes INT CHECK (estimated_duration_minutes IS NULL OR estimated_duration_minutes > 0),
    status task_status_enum NOT NULL DEFAULT 'pending',
    assigned_at TIMESTAMPTZ,
    started_at TIMESTAMPTZ,
    arrived_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. task_assignments
CREATE TABLE task_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES collection_tasks(id) ON DELETE CASCADE,
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE RESTRICT,
    vehicle_id UUID REFERENCES vehicles(id) ON DELETE RESTRICT,
    assigned_by assignment_type NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    unassigned_at TIMESTAMPTZ,
    unassignment_reason TEXT
);

-- 18. task_status_history
CREATE TABLE task_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES collection_tasks(id) ON DELETE CASCADE,
    status task_status_enum NOT NULL,
    changed_by_type actor_type_enum NOT NULL,
    changed_by_id UUID,
    notes TEXT,
    location GEOGRAPHY(POINT, 4326),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. task_sla
CREATE TABLE task_sla (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL UNIQUE REFERENCES collection_tasks(id) ON DELETE CASCADE,
    assignment_deadline TIMESTAMPTZ,
    arrival_deadline TIMESTAMPTZ,
    completion_deadline TIMESTAMPTZ,
    assignment_met BOOLEAN,
    arrival_met BOOLEAN,
    completion_met BOOLEAN,
    is_escalated BOOLEAN NOT NULL DEFAULT false,
    escalated_at TIMESTAMPTZ
);

-- 20. task_evidence
CREATE TABLE task_evidence (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES collection_tasks(id) ON DELETE CASCADE,
    evidence_type evidence_type_enum NOT NULL,
    photo_url TEXT,
    location GEOGRAPHY(POINT, 4326),
    captured_at TIMESTAMPTZ,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. completion_verifications
CREATE TABLE completion_verifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    task_id UUID NOT NULL REFERENCES collection_tasks(id) ON DELETE CASCADE,
    complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    verified_by_type actor_type_enum NOT NULL,
    verified_by_id UUID,
    decision verification_decision NOT NULL,
    citizen_satisfied BOOLEAN,
    dispute_reason TEXT,
    dispute_photo_url TEXT,
    officer_decision officer_decision_enum,
    officer_notes TEXT,
    decided_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 22 (dependency parent for driver_incentives). incentive_rules
CREATE TABLE incentive_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    points INT NOT NULL,
    condition_type incentive_condition NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 23. driver_incentives
CREATE TABLE driver_incentives (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    task_id UUID REFERENCES collection_tasks(id) ON DELETE SET NULL,
    rule_id UUID NOT NULL REFERENCES incentive_rules(id) ON DELETE RESTRICT,
    points INT NOT NULL,
    reason TEXT,
    status incentive_status NOT NULL DEFAULT 'pending',
    confirmed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 24. notifications
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_type actor_type_enum NOT NULL,
    recipient_id UUID NOT NULL,
    title VARCHAR(200) NOT NULL,
    body TEXT NOT NULL,
    data JSONB DEFAULT '{}'::jsonb,
    type notification_type NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT false,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 25. audit_logs
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_type actor_type_enum NOT NULL,
    actor_id UUID,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID,
    old_data JSONB,
    new_data JSONB,
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. Indexes (Foreign Keys, GIST Spatial, Status, Emails, Identifiers)
-- ============================================================================

-- super_admins (email indexed via UNIQUE constraint)
CREATE INDEX idx_super_admins_email ON super_admins (LOWER(email));

-- zonal_offices
CREATE INDEX idx_zonal_offices_created_by ON zonal_offices (created_by);
CREATE INDEX idx_zonal_offices_email ON zonal_offices (LOWER(email)) WHERE email IS NOT NULL;
CREATE INDEX idx_zonal_offices_jurisdiction_polygon ON zonal_offices USING GIST (jurisdiction_polygon);

-- office_users
CREATE INDEX idx_office_users_zonal_office_id ON office_users (zonal_office_id);
CREATE INDEX idx_office_users_email ON office_users (LOWER(email));
CREATE INDEX idx_office_users_role ON office_users (role);

-- citizens
CREATE INDEX idx_citizens_email ON citizens (LOWER(email));
CREATE INDEX idx_citizens_phone ON citizens (phone) WHERE phone IS NOT NULL;

-- drivers
CREATE INDEX idx_drivers_zonal_office_id ON drivers (zonal_office_id);
CREATE INDEX idx_drivers_email ON drivers (email);
CREATE INDEX idx_drivers_email_lower ON drivers (LOWER(email)) WHERE email IS NOT NULL;
CREATE INDEX idx_drivers_is_active ON drivers (is_active);

-- vehicles
CREATE INDEX idx_vehicles_zonal_office_id ON vehicles (zonal_office_id);
CREATE INDEX idx_vehicles_available_active ON vehicles (zonal_office_id, vehicle_type, is_available) WHERE is_active = true;

-- collection_areas
CREATE INDEX idx_collection_areas_zonal_office_id ON collection_areas (zonal_office_id);
CREATE INDEX idx_collection_areas_boundary ON collection_areas USING GIST (boundary);

-- driver_area_assignments
CREATE INDEX idx_driver_area_assignments_driver_id ON driver_area_assignments (driver_id);
CREATE INDEX idx_driver_area_assignments_collection_area_id ON driver_area_assignments (collection_area_id);
CREATE UNIQUE INDEX idx_driver_area_assignments_active_unique
    ON driver_area_assignments (driver_id, collection_area_id)
    WHERE unassigned_at IS NULL;

-- driver_shifts
CREATE INDEX idx_driver_shifts_driver_id ON driver_shifts (driver_id);
CREATE INDEX idx_driver_shifts_is_active ON driver_shifts (is_active);

-- driver_attendance
CREATE INDEX idx_driver_attendance_driver_id ON driver_attendance (driver_id);
CREATE INDEX idx_driver_attendance_shift_id ON driver_attendance (shift_id);
CREATE INDEX idx_driver_attendance_status ON driver_attendance (status);
CREATE INDEX idx_driver_attendance_date ON driver_attendance (date);

-- driver_status_history
CREATE INDEX idx_driver_status_history_driver_id ON driver_status_history (driver_id);
CREATE INDEX idx_driver_status_history_status ON driver_status_history (status);
CREATE INDEX idx_driver_status_history_changed_at ON driver_status_history (driver_id, changed_at DESC);
CREATE INDEX idx_driver_status_history_location ON driver_status_history USING GIST (location);

-- location_sessions
CREATE INDEX idx_location_sessions_driver_id ON location_sessions (driver_id);
CREATE INDEX idx_location_sessions_active ON location_sessions (driver_id, is_active) WHERE is_active = true;

-- driver_locations
CREATE INDEX idx_driver_locations_driver_id ON driver_locations (driver_id);
CREATE INDEX idx_driver_locations_session_id ON driver_locations (session_id);
CREATE INDEX idx_driver_locations_location ON driver_locations USING GIST (location);
CREATE INDEX idx_driver_locations_recorded_at ON driver_locations (driver_id, recorded_at DESC);

-- complaints (complaint_number also has UNIQUE B-tree index)
CREATE INDEX idx_complaints_complaint_number ON complaints (complaint_number);
CREATE INDEX idx_complaints_citizen_id ON complaints (citizen_id);
CREATE INDEX idx_complaints_collection_area_id ON complaints (collection_area_id);
CREATE INDEX idx_complaints_zonal_office_id ON complaints (zonal_office_id);
CREATE INDEX idx_complaints_duplicate_of ON complaints (duplicate_of);
CREATE INDEX idx_complaints_location ON complaints USING GIST (location);
CREATE INDEX idx_complaints_status ON complaints (status);
CREATE INDEX idx_complaints_priority ON complaints (priority);
CREATE INDEX idx_complaints_waste_category ON complaints (waste_category);
CREATE INDEX idx_complaints_created_at ON complaints (created_at DESC);

-- complaint_photos
CREATE INDEX idx_complaint_photos_complaint_id ON complaint_photos (complaint_id);
CREATE INDEX idx_complaint_photos_uploaded_by ON complaint_photos (uploaded_by_type, uploaded_by_id);

-- collection_tasks
CREATE INDEX idx_collection_tasks_complaint_id ON collection_tasks (complaint_id);
CREATE INDEX idx_collection_tasks_zonal_office_id ON collection_tasks (zonal_office_id);
CREATE INDEX idx_collection_tasks_assigned_driver_id ON collection_tasks (assigned_driver_id);
CREATE INDEX idx_collection_tasks_assigned_vehicle_id ON collection_tasks (assigned_vehicle_id);
CREATE INDEX idx_collection_tasks_status ON collection_tasks (status);
CREATE INDEX idx_collection_tasks_priority_score ON collection_tasks (priority_score DESC);

-- task_assignments
CREATE INDEX idx_task_assignments_task_id ON task_assignments (task_id);
CREATE INDEX idx_task_assignments_driver_id ON task_assignments (driver_id);
CREATE INDEX idx_task_assignments_vehicle_id ON task_assignments (vehicle_id);

-- task_status_history
CREATE INDEX idx_task_status_history_task_id ON task_status_history (task_id);
CREATE INDEX idx_task_status_history_status ON task_status_history (status);
CREATE INDEX idx_task_status_history_location ON task_status_history USING GIST (location);
CREATE INDEX idx_task_status_history_changed_at ON task_status_history (task_id, changed_at DESC);

-- task_sla (task_id also indexed via UNIQUE constraint)
CREATE INDEX idx_task_sla_task_id ON task_sla (task_id);
CREATE INDEX idx_task_sla_escalated ON task_sla (is_escalated) WHERE is_escalated = true;
CREATE INDEX idx_task_sla_deadlines ON task_sla (assignment_deadline, arrival_deadline, completion_deadline);

-- task_evidence
CREATE INDEX idx_task_evidence_task_id ON task_evidence (task_id);
CREATE INDEX idx_task_evidence_location ON task_evidence USING GIST (location);

-- completion_verifications
CREATE INDEX idx_completion_verifications_task_id ON completion_verifications (task_id);
CREATE INDEX idx_completion_verifications_complaint_id ON completion_verifications (complaint_id);
CREATE INDEX idx_completion_verifications_decision ON completion_verifications (decision);

-- incentive_rules
CREATE INDEX idx_incentive_rules_condition_type ON incentive_rules (condition_type);
CREATE INDEX idx_incentive_rules_is_active ON incentive_rules (is_active);

-- driver_incentives
CREATE INDEX idx_driver_incentives_driver_id ON driver_incentives (driver_id);
CREATE INDEX idx_driver_incentives_task_id ON driver_incentives (task_id);
CREATE INDEX idx_driver_incentives_rule_id ON driver_incentives (rule_id);
CREATE INDEX idx_driver_incentives_status ON driver_incentives (status);

-- notifications
CREATE INDEX idx_notifications_recipient ON notifications (recipient_type, recipient_id, is_read, created_at DESC);
CREATE INDEX idx_notifications_type ON notifications (type);

-- audit_logs
CREATE INDEX idx_audit_logs_actor ON audit_logs (actor_type, actor_id);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs (created_at DESC);

-- ============================================================================
-- 6. Triggers
-- ============================================================================

-- Auto-generate complaint_number on INSERT
CREATE TRIGGER trg_complaints_generate_number
    BEFORE INSERT ON complaints
    FOR EACH ROW
    EXECUTE FUNCTION generate_complaint_number();

-- Auto-update updated_at on UPDATE for all tables carrying updated_at
CREATE TRIGGER trg_super_admins_updated_at
    BEFORE UPDATE ON super_admins
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_zonal_offices_updated_at
    BEFORE UPDATE ON zonal_offices
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_office_users_updated_at
    BEFORE UPDATE ON office_users
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_citizens_updated_at
    BEFORE UPDATE ON citizens
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_drivers_updated_at
    BEFORE UPDATE ON drivers
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_vehicles_updated_at
    BEFORE UPDATE ON vehicles
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_collection_areas_updated_at
    BEFORE UPDATE ON collection_areas
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_complaints_updated_at
    BEFORE UPDATE ON complaints
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_collection_tasks_updated_at
    BEFORE UPDATE ON collection_tasks
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();
