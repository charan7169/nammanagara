import path from 'path';
import { PoolClient } from 'pg';
import { getClient, query } from '../../config/database';
import { getIO } from '../../config/socket';
import { AppError } from '../../middleware/errorHandler';
import { ActorType, DriverStatus, TaskStatus } from '../../types';
import { recordAuditLog } from '../../utils/audit';
import { allocatePendingComplaintsForUnit } from '../allocation/allocation.service';
import { computeTimeAttackTarget, type TimeAttackTarget } from '../allocation/allocation.scoring';
import { assertValidTaskTransition } from './driver.validation';

export interface DriverUnitInfo {
  unitId: string;
  unitCode: string;
  unitName: string;
  zonalOfficeId: string;
  dutyStatus: DriverStatus;
  isAvailable: boolean;
  isActive: boolean;
  vehicle: {
    id: string;
    registrationNumber: string;
    vehicleType: string;
    capacityKg: number | null;
  };
  areas: Array<{ id: string; name: string; code: string; isPrimary: boolean }>;
}

export interface DriverTaskSummary {
  id: string;
  complaintId: string;
  complaintNumber: string;
  priority: string;
  wasteCategory: string;
  address: string | null;
  description: string | null;
  status: TaskStatus;
  latitude: number;
  longitude: number;
  distanceKm: number | null;
  estimatedMinutes: number | null;
  citizenName: string;
  collectionAreaName: string | null;
  assignedAt: Date | null;
  startedAt: Date | null;
  arrivedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  collaboratorCount?: number;
  collaboratorUnitCodes?: string[];
  timeAttack?: TimeAttackTarget;
}

export interface DisposalWindowInfo {
  windowMinutes: number;
  deadlineAt: Date;
  targetLabel: string;
  latitude: number;
  longitude: number;
}

export interface DriverTaskDetail extends DriverTaskSummary {
  photos: string[];
  completionPhotos: string[];
  bonusAwarded?: number;
  disposalWindow?: DisposalWindowInfo;
  timeline: Array<{
    status: string;
    notes: string | null;
    changedAt: Date;
  }>;
}

async function getAuthorizedUnitForDriver(
  client: PoolClient,
  driverId: string,
  lockUnit = false
): Promise<DriverUnitInfo> {
  const res = await client.query<{
    unit_id: string;
    unit_code: string;
    unit_name: string;
    zonal_office_id: string;
    duty_status: DriverStatus;
    is_available: boolean;
    is_active: boolean;
    driver_active: boolean;
    vehicle_id: string | null;
    vehicle_reg: string | null;
    vehicle_type: string | null;
    vehicle_capacity: string | null;
    vehicle_active: boolean | null;
  }>(
    `
      SELECT
        cu.id AS unit_id,
        cu.unit_code,
        cu.name AS unit_name,
        cu.zonal_office_id,
        cu.duty_status::text AS duty_status,
        cu.is_available,
        cu.is_active,
        d.is_active AS driver_active,
        v.id AS vehicle_id,
        v.registration_number AS vehicle_reg,
        v.vehicle_type::text AS vehicle_type,
        v.capacity_kg AS vehicle_capacity,
        v.is_active AS vehicle_active
      FROM collector_units cu
      JOIN drivers d ON d.id = cu.current_driver_id
      LEFT JOIN vehicles v ON v.id = cu.current_vehicle_id
      WHERE cu.current_driver_id = $1
      LIMIT 1
      ${lockUnit ? 'FOR UPDATE OF cu' : ''}
    `,
    [driverId]
  );

  const row = res.rows[0];
  if (!row) {
    throw new AppError(
      'Your driver account is not currently assigned to an active Collector Unit',
      403
    );
  }
  if (!row.driver_active || !row.is_active) {
    throw new AppError('Collector Unit or driver account is inactive', 403);
  }
  if (!row.vehicle_id || !row.vehicle_active) {
    throw new AppError('Collector Unit does not have an active assigned vehicle', 403);
  }

  const areasRes = await client.query<{
    id: string;
    name: string;
    code: string;
    is_primary: boolean;
  }>(
    `
      SELECT ca.id, ca.name, ca.code, cua.is_primary
      FROM collector_unit_area_assignments cua
      JOIN collection_areas ca ON ca.id = cua.collection_area_id
      WHERE cua.collector_unit_id = $1 AND cua.unassigned_at IS NULL AND ca.is_active = true
      ORDER BY cua.is_primary DESC, ca.name ASC
    `,
    [row.unit_id]
  );

  return {
    unitId: row.unit_id,
    unitCode: row.unit_code,
    unitName: row.unit_name,
    zonalOfficeId: row.zonal_office_id,
    dutyStatus: row.duty_status,
    isAvailable: row.is_available,
    isActive: row.is_active,
    vehicle: {
      id: row.vehicle_id,
      registrationNumber: row.vehicle_reg ?? '',
      vehicleType: row.vehicle_type ?? 'auto',
      capacityKg: row.vehicle_capacity !== null ? Number(row.vehicle_capacity) : null,
    },
    areas: areasRes.rows.map((a) => ({
      id: a.id,
      name: a.name,
      code: a.code,
      isPrimary: a.is_primary,
    })),
  };
}

export async function startDuty(
  driverId: string,
  coords?: { latitude: number; longitude: number; accuracy?: number },
  ipAddress?: string
): Promise<{
  sessionId: string;
  startedAt: Date;
  unit: DriverUnitInfo;
}> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const unit = await getAuthorizedUnitForDriver(client, driverId, true);

    const existingSession = await client.query<{ id: string }>(
      'SELECT id FROM location_sessions WHERE driver_id = $1 AND is_active = true LIMIT 1 FOR UPDATE',
      [driverId]
    );
    if (existingSession.rows[0]) {
      throw new AppError('An active duty session is already running', 409);
    }

    // Validate configured shifts if the driver has active shift schedules
    const shiftsRes = await client.query<{
      id: string;
      start_time: string;
      end_time: string;
      days_of_week: number[];
    }>(
      `
        SELECT id, start_time::text, end_time::text, days_of_week
        FROM driver_shifts
        WHERE driver_id = $1 AND is_active = true
      `,
      [driverId]
    );

    if (shiftsRes.rows.length > 0) {
      const nowCheck = await client.query<{
        dow: number;
        cur_time: string;
        cur_date: string;
      }>(
        `
          SELECT
            EXTRACT(ISODOW FROM (NOW() AT TIME ZONE 'Asia/Kolkata'))::int AS dow,
            TO_CHAR(NOW() AT TIME ZONE 'Asia/Kolkata', 'HH24:MI:SS') AS cur_time,
            TO_CHAR(NOW() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS cur_date
        `
      );
      const { dow, cur_time, cur_date } = nowCheck.rows[0];
      const matchingShift = shiftsRes.rows.find(
        (s) =>
          s.days_of_week.includes(dow) &&
          cur_time <= s.end_time
      );
      if (!matchingShift) {
        throw new AppError('Cannot start duty outside your scheduled shift window', 403);
      }

      const attendanceStatus = cur_time > matchingShift.start_time ? 'late' : 'present';
      await client.query(
        `
          INSERT INTO driver_attendance (driver_id, shift_id, date, check_in, status)
          VALUES ($1, $2, $3::date, NOW(), $4::attendance_status)
          ON CONFLICT (driver_id, shift_id, date)
          DO UPDATE SET check_in = COALESCE(driver_attendance.check_in, NOW())
        `,
        [driverId, matchingShift.id, cur_date, attendanceStatus]
      );
    }

    const sessionRes = await client.query<{ id: string; started_at: Date }>(
      `
        INSERT INTO location_sessions (driver_id, collector_unit_id, is_active)
        VALUES ($1, $2, true)
        RETURNING id, started_at
      `,
      [driverId, unit.unitId]
    );
    const session = sessionRes.rows[0];

    if (coords) {
      await client.query(
        `
          INSERT INTO driver_locations (driver_id, session_id, collector_unit_id, location, accuracy)
          VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $6)
        `,
        [driverId, session.id, unit.unitId, coords.longitude, coords.latitude, coords.accuracy ?? null]
      );
    }

    await client.query(
      `
        INSERT INTO driver_status_history (driver_id, collector_unit_id, status, location)
        VALUES (
          $1,
          $2,
          'available',
          ${coords ? 'ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography' : 'NULL'}
        )
      `,
      coords ? [driverId, unit.unitId, coords.longitude, coords.latitude] : [driverId, unit.unitId]
    );

    await client.query(
      `
        UPDATE collector_units
        SET duty_status = 'available', is_available = true, updated_at = NOW()
        WHERE id = $1
      `,
      [unit.unitId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.DRIVER,
      actorId: driverId,
      action: 'collector_unit.duty_started',
      entityType: 'collector_unit',
      entityId: unit.unitId,
      newData: { sessionId: session.id },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');

    void allocatePendingComplaintsForUnit(unit.unitId);

    return {
      sessionId: session.id,
      startedAt: session.started_at,
      unit: {
        ...unit,
        dutyStatus: DriverStatus.AVAILABLE,
        isAvailable: true,
      },
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function endDuty(
  driverId: string,
  ipAddress?: string
): Promise<{ endedAt: Date; unitId: string }> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const unit = await getAuthorizedUnitForDriver(client, driverId, true);

    const activeTasks = await client.query<{ id: string }>(
      `
        SELECT id FROM collection_tasks
        WHERE collector_unit_id = $1 AND status = 'in_progress'
        LIMIT 1
      `,
      [unit.unitId]
    );
    if (activeTasks.rows[0]) {
      throw new AppError(
        'Finish your in-progress collection before ending duty',
        409
      );
    }

    const sessionRes = await client.query<{ id: string }>(
      `
        UPDATE location_sessions
        SET is_active = false, ended_at = NOW()
        WHERE driver_id = $1 AND is_active = true
        RETURNING id
      `,
      [driverId]
    );
    if (!sessionRes.rows[0]) {
      throw new AppError('No active duty session found', 400);
    }

    await client.query(
      `
        INSERT INTO driver_status_history (driver_id, collector_unit_id, status)
        VALUES ($1, $2, 'off_duty')
      `,
      [driverId, unit.unitId]
    );

    await client.query(
      `
        UPDATE collector_units
        SET duty_status = 'off_duty', is_available = false, updated_at = NOW()
        WHERE id = $1
      `,
      [unit.unitId]
    );

    await client.query(
      `
        UPDATE driver_attendance
        SET check_out = NOW()
        WHERE driver_id = $1
          AND date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date
          AND check_out IS NULL
      `,
      [driverId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.DRIVER,
      actorId: driverId,
      action: 'collector_unit.duty_ended',
      entityType: 'collector_unit',
      entityId: unit.unitId,
      newData: { sessionId: sessionRes.rows[0].id },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');

    return {
      endedAt: new Date(),
      unitId: unit.unitId,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function recordDriverLocation(
  driverId: string,
  payload: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    speed?: number;
    heading?: number;
  }
): Promise<{
  zonalOfficeId: string;
  unitId: string;
  unitCode: string;
  recordedAt: Date;
}> {
  const sessionRes = await query<{
    session_id: string;
    unit_id: string;
    unit_code: string;
    zonal_office_id: string;
  }>(
    `
      SELECT
        ls.id AS session_id,
        cu.id AS unit_id,
        cu.unit_code,
        cu.zonal_office_id
      FROM location_sessions ls
      JOIN collector_units cu ON cu.current_driver_id = ls.driver_id
      WHERE ls.driver_id = $1
        AND ls.is_active = true
        AND cu.is_active = true
        AND cu.duty_status <> 'off_duty'
      LIMIT 1
    `,
    [driverId]
  );

  const active = sessionRes.rows[0];
  if (!active) {
    throw new AppError('GPS tracking is only allowed during an active duty session', 403);
  }

  const insertRes = await query<{ recorded_at: Date }>(
    `
      INSERT INTO driver_locations (
        driver_id, session_id, collector_unit_id, location, accuracy, speed, heading
      )
      VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $6, $7, $8)
      RETURNING recorded_at
    `,
    [
      driverId,
      active.session_id,
      active.unit_id,
      payload.longitude,
      payload.latitude,
      payload.accuracy ?? null,
      payload.speed ?? null,
      payload.heading ?? null,
    ]
  );

  const recordedAt = insertRes.rows[0].recorded_at;
  const io = getIO();
  if (io) {
    io.to(`zone:${active.zonal_office_id}`).emit('driver:location:update', {
      driverId,
      collectorUnitId: active.unit_id,
      unitCode: active.unit_code,
      lat: payload.latitude,
      lng: payload.longitude,
      accuracy: payload.accuracy ?? null,
      speed: payload.speed ?? null,
      heading: payload.heading ?? null,
      timestamp: recordedAt.toISOString(),
    });
  }

  return {
    zonalOfficeId: active.zonal_office_id,
    unitId: active.unit_id,
    unitCode: active.unit_code,
    recordedAt,
  };
}

export async function getDriverDashboard(driverId: string): Promise<{
  unit: DriverUnitInfo | null;
  activeSession: { id: string; startedAt: Date } | null;
  currentTask: DriverTaskSummary | null;
  upcomingTasks: DriverTaskSummary[];
  stats: { completedToday: number; pendingCount: number };
}> {
  const client = await getClient();

  try {
    let unit: DriverUnitInfo | null = null;
    try {
      unit = await getAuthorizedUnitForDriver(client, driverId, false);
    } catch {
      unit = null;
    }

    const [sessionRes, tasksRes, statsRes] = await Promise.all([
      query<{ id: string; started_at: Date }>(
        'SELECT id, started_at FROM location_sessions WHERE driver_id = $1 AND is_active = true LIMIT 1',
        [driverId]
      ),
      unit
        ? query<{
            id: string;
            complaint_id: string;
            complaint_number: string;
            priority: string;
            waste_category: string;
            address: string | null;
            description: string | null;
            status: TaskStatus;
            latitude: number;
            longitude: number;
            distance_meters: number | null;
            estimated_duration_minutes: number | null;
            citizen_name: string;
            collection_area_name: string | null;
            assigned_at: Date | null;
            started_at: Date | null;
            arrived_at: Date | null;
            completed_at: Date | null;
            created_at: Date;
            collaborator_unit_codes: string[] | null;
          }>(
            `
              WITH latest_loc AS (
                SELECT location
                FROM driver_locations
                WHERE driver_id = $1
                ORDER BY recorded_at DESC
                LIMIT 1
              )
              SELECT
                ct.id,
                ct.complaint_id,
                c.complaint_number,
                c.priority::text AS priority,
                c.waste_category::text AS waste_category,
                c.address,
                c.description,
                ct.status::text AS status,
                ST_Y(c.location::geometry) AS latitude,
                ST_X(c.location::geometry) AS longitude,
                CASE
                  WHEN ll.location IS NOT NULL THEN ST_Distance(c.location, ll.location)
                  ELSE NULL
                END AS distance_meters,
                ct.estimated_duration_minutes,
                cit.name AS citizen_name,
                ca.name AS collection_area_name,
                ct.assigned_at,
                ct.started_at,
                ct.arrived_at,
                ct.completed_at,
                ct.created_at,
                ARRAY(
                  SELECT cu_ta.unit_code
                  FROM task_assignments ta
                  JOIN collector_units cu_ta ON cu_ta.id = ta.collector_unit_id
                  WHERE ta.task_id = ct.id AND ta.unassigned_at IS NULL
                  ORDER BY ta.assigned_at ASC
                ) AS collaborator_unit_codes
              FROM collection_tasks ct
              JOIN complaints c ON c.id = ct.complaint_id
              JOIN citizens cit ON cit.id = c.citizen_id
              LEFT JOIN collection_areas ca ON ca.id = c.collection_area_id
              LEFT JOIN latest_loc ll ON true
              WHERE (
                ct.collector_unit_id = $2
                OR EXISTS (
                  SELECT 1 FROM task_assignments ta
                  WHERE ta.task_id = ct.id
                    AND ta.collector_unit_id = $2
                    AND ta.unassigned_at IS NULL
                )
              )
                AND ct.status IN ('assigned', 'en_route', 'arrived', 'in_progress')
              ORDER BY
                CASE ct.status
                  WHEN 'in_progress' THEN 0
                  WHEN 'arrived' THEN 1
                  WHEN 'en_route' THEN 2
                  ELSE 3
                END ASC,
                ct.priority_score DESC,
                ct.created_at ASC
            `,
            [driverId, unit.unitId]
          )
        : Promise.resolve({ rows: [] }),
      unit
        ? query<{ completed_today: string; pending_count: string }>(
            `
              SELECT
                COUNT(*) FILTER (
                  WHERE status = 'completed'
                    AND (completed_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date
                )::text AS completed_today,
                COUNT(*) FILTER (
                  WHERE status IN ('assigned', 'en_route', 'arrived', 'in_progress')
                )::text AS pending_count
              FROM collection_tasks
              WHERE collector_unit_id = $1
            `,
            [unit.unitId]
          )
        : Promise.resolve({ rows: [{ completed_today: '0', pending_count: '0' }] }),
    ]);

    const now = new Date();
    const mappedTasks: DriverTaskSummary[] = tasksRes.rows.map((r, index) => {
      const distanceKm =
        r.distance_meters !== null ? Number((r.distance_meters / 1000).toFixed(2)) : null;
      const isQueuedBehindActive = index > 0 && r.status === TaskStatus.ASSIGNED;
      const timerStart = isQueuedBehindActive
        ? now
        : r.started_at ?? r.assigned_at ?? r.created_at;
      const collaboratorUnitCodes: string[] = Array.isArray(r.collaborator_unit_codes)
        ? r.collaborator_unit_codes
        : [];
      const collaboratorCount = Math.max(1, collaboratorUnitCodes.length);
      const timeAttack = computeTimeAttackTarget(
        r.waste_category,
        r.priority,
        r.distance_meters,
        timerStart,
        now,
        collaboratorCount
      );
      return {
        id: r.id,
        complaintId: r.complaint_id,
        complaintNumber: r.complaint_number,
        priority: r.priority,
        wasteCategory: r.waste_category,
        address: r.address,
        description: r.description,
        status: r.status,
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
        distanceKm,
        estimatedMinutes:
          r.estimated_duration_minutes ??
          (distanceKm !== null ? Math.max(3, Math.round((distanceKm / 20) * 60)) : null),
        citizenName: r.citizen_name,
        collectionAreaName: r.collection_area_name,
        assignedAt: r.assigned_at,
        startedAt: r.started_at,
        arrivedAt: r.arrived_at,
        completedAt: r.completed_at,
        createdAt: r.created_at,
        collaboratorCount,
        collaboratorUnitCodes,
        timeAttack: {
          ...timeAttack,
          timerPaused: isQueuedBehindActive,
        },
      };
    });

    const statsRow = statsRes.rows[0];
    return {
      unit,
      activeSession: sessionRes.rows[0]
        ? { id: sessionRes.rows[0].id, startedAt: sessionRes.rows[0].started_at }
        : null,
      currentTask: mappedTasks[0] ?? null,
      upcomingTasks: mappedTasks.slice(1),
      stats: {
        completedToday: Number(statsRow?.completed_today ?? 0),
        pendingCount: Number(statsRow?.pending_count ?? 0),
      },
    };
  } finally {
    client.release();
  }
}

export async function getDriverTaskDetail(
  driverId: string,
  taskId: string
): Promise<DriverTaskDetail | null> {
  const taskRes = await query<{
    id: string;
    complaint_id: string;
    complaint_number: string;
    priority: string;
    waste_category: string;
    address: string | null;
    description: string | null;
    status: TaskStatus;
    latitude: number;
    longitude: number;
    estimated_duration_minutes: number | null;
    citizen_name: string;
    collection_area_name: string | null;
    assigned_at: Date | null;
    started_at: Date | null;
    arrived_at: Date | null;
    completed_at: Date | null;
    created_at: Date;
    original_photos: string[];
    completion_photos: string[];
  }>(
    `
      SELECT
        ct.id,
        ct.complaint_id,
        c.complaint_number,
        c.priority::text AS priority,
        c.waste_category::text AS waste_category,
        c.address,
        c.description,
        ct.status::text AS status,
        ST_Y(c.location::geometry) AS latitude,
        ST_X(c.location::geometry) AS longitude,
        ct.estimated_duration_minutes,
        cit.name AS citizen_name,
        ca.name AS collection_area_name,
        ct.assigned_at,
        ct.started_at,
        ct.arrived_at,
        ct.completed_at,
        ct.created_at,
        COALESCE(
          (SELECT array_agg(cp.photo_url ORDER BY cp.uploaded_at)
           FROM complaint_photos cp WHERE cp.complaint_id = c.id AND cp.photo_type = 'original'),
          ARRAY[]::text[]
        ) AS original_photos,
        COALESCE(
          (SELECT array_agg(cp.photo_url ORDER BY cp.uploaded_at)
           FROM complaint_photos cp WHERE cp.complaint_id = c.id AND cp.photo_type = 'completion'),
          ARRAY[]::text[]
        ) AS completion_photos
      FROM collection_tasks ct
      JOIN complaints c ON c.id = ct.complaint_id
      JOIN citizens cit ON cit.id = c.citizen_id
      LEFT JOIN collection_areas ca ON ca.id = c.collection_area_id
      LEFT JOIN collector_units cu ON cu.id = ct.collector_unit_id
      WHERE ct.id = $1
        AND (
          cu.current_driver_id = $2
          OR ct.assigned_driver_id = $2
          OR EXISTS (
            SELECT 1 FROM task_assignments ta
            WHERE ta.task_id = ct.id
              AND ta.driver_id = $2
              AND ta.unassigned_at IS NULL
          )
        )
    `,
    [taskId, driverId]
  );

  const row = taskRes.rows[0];
  if (!row) {
    return null;
  }

  const timelineRes = await query<{
    status: string;
    notes: string | null;
    changed_at: Date;
  }>(
    `
      SELECT status::text AS status, notes, changed_at
      FROM task_status_history
      WHERE task_id = $1
      ORDER BY changed_at ASC
    `,
    [taskId]
  );

  const mapPhoto = (urls: string[]) =>
    urls.map((u) => `/api/v1/driver/tasks/${row.id}/photos/${path.basename(u)}`);

  return {
    id: row.id,
    complaintId: row.complaint_id,
    complaintNumber: row.complaint_number,
    priority: row.priority,
    wasteCategory: row.waste_category,
    address: row.address,
    description: row.description,
    status: row.status,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    distanceKm: null,
    estimatedMinutes: row.estimated_duration_minutes,
    citizenName: row.citizen_name,
    collectionAreaName: row.collection_area_name,
    assignedAt: row.assigned_at,
    startedAt: row.started_at,
    arrivedAt: row.arrived_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    photos: mapPhoto(row.original_photos ?? []),
    completionPhotos: mapPhoto(row.completion_photos ?? []),
    timeline: timelineRes.rows.map((t) => ({
      status: t.status,
      notes: t.notes,
      changedAt: t.changed_at,
    })),
  };
}

export async function getDriverTaskPhotoPath(
  driverId: string,
  taskId: string,
  filename: string
): Promise<string | null> {
  const photoUrl = `/uploads/complaints/${filename}`;
  const res = await query<{ photo_url: string }>(
    `
      SELECT cp.photo_url
      FROM complaint_photos cp
      JOIN collection_tasks ct ON ct.complaint_id = cp.complaint_id
      LEFT JOIN collector_units cu ON cu.id = ct.collector_unit_id
      WHERE ct.id = $1
        AND (
          cu.current_driver_id = $2
          OR ct.assigned_driver_id = $2
          OR EXISTS (
            SELECT 1 FROM task_assignments ta
            WHERE ta.task_id = ct.id
              AND ta.driver_id = $2
              AND ta.unassigned_at IS NULL
          )
        )
        AND cp.photo_url = $3
      LIMIT 1
    `,
    [taskId, driverId, photoUrl]
  );
  return res.rows[0]?.photo_url ?? null;
}

export async function transitionDriverTask(
  driverId: string,
  taskId: string,
  nextStatus: TaskStatus.EN_ROUTE | TaskStatus.ARRIVED | TaskStatus.IN_PROGRESS,
  coords?: { latitude: number; longitude: number },
  notes?: string
): Promise<DriverTaskDetail> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const unit = await getAuthorizedUnitForDriver(client, driverId, true);
    if (unit.dutyStatus === DriverStatus.OFF_DUTY) {
      throw new AppError('Start duty before updating collection tasks', 403);
    }

    const taskRes = await client.query<{
      id: string;
      complaint_id: string;
      status: TaskStatus;
    }>(
      `
        SELECT id, complaint_id, status::text AS status
        FROM collection_tasks
        WHERE id = $1 AND collector_unit_id = $2
        FOR UPDATE
      `,
      [taskId, unit.unitId]
    );
    const task = taskRes.rows[0];
    if (!task) {
      throw new AppError('Task not found for your Collector Unit', 404);
    }

    assertValidTaskTransition(task.status, nextStatus);

    if (nextStatus === TaskStatus.EN_ROUTE) {
      await client.query(
        `UPDATE collection_tasks SET status = 'en_route', updated_at = NOW() WHERE id = $1`,
        [taskId]
      );
      await client.query(
        `UPDATE complaints SET status = 'driver_en_route', updated_at = NOW() WHERE id = $1`,
        [task.complaint_id]
      );
      await client.query(
        `UPDATE collector_units SET duty_status = 'en_route', is_available = false, updated_at = NOW() WHERE id = $1`,
        [unit.unitId]
      );
    } else if (nextStatus === TaskStatus.ARRIVED) {
      await client.query(
        `UPDATE collection_tasks SET status = 'arrived', arrived_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [taskId]
      );
      await client.query(
        `
          UPDATE task_sla
          SET arrival_met = CASE WHEN arrival_deadline IS NOT NULL THEN NOW() <= arrival_deadline ELSE true END
          WHERE task_id = $1
        `,
        [taskId]
      );
    } else if (nextStatus === TaskStatus.IN_PROGRESS) {
      await client.query(
        `UPDATE collection_tasks SET status = 'in_progress', started_at = NOW(), updated_at = NOW() WHERE id = $1`,
        [taskId]
      );
      await client.query(
        `UPDATE complaints SET status = 'collecting', updated_at = NOW() WHERE id = $1`,
        [task.complaint_id]
      );
      await client.query(
        `UPDATE collector_units SET duty_status = 'collecting', is_available = false, updated_at = NOW() WHERE id = $1`,
        [unit.unitId]
      );
    }

    await client.query(
      `
        INSERT INTO task_status_history (task_id, status, changed_by_type, changed_by_id, notes, location)
        VALUES (
          $1,
          $2::task_status_enum,
          'driver',
          $3,
          $4,
          ${coords ? 'ST_SetSRID(ST_MakePoint($5, $6), 4326)::geography' : 'NULL'}
        )
      `,
      coords
        ? [taskId, nextStatus, driverId, notes ?? null, coords.longitude, coords.latitude]
        : [taskId, nextStatus, driverId, notes ?? null]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const detail = await getDriverTaskDetail(driverId, taskId);
  if (!detail) {
    throw new AppError('Task not found', 404);
  }
  return detail;
}

export async function getComplaintPhotoUrlsForTask(
  driverId: string,
  taskId: string
): Promise<string[]> {
  const res = await query<{ photo_url: string }>(
    `
      SELECT cp.photo_url
      FROM collection_tasks ct
      LEFT JOIN collector_units cu ON cu.id = ct.collector_unit_id
      JOIN complaint_photos cp ON cp.complaint_id = ct.complaint_id AND cp.photo_type = 'original'
      WHERE ct.id = $1
        AND (
          cu.current_driver_id = $2
          OR ct.assigned_driver_id = $2
          OR EXISTS (
            SELECT 1 FROM task_assignments ta
            WHERE ta.task_id = ct.id
              AND ta.driver_id = $2
              AND ta.unassigned_at IS NULL
          )
        )
      ORDER BY cp.uploaded_at ASC
      LIMIT 3
    `,
    [taskId, driverId]
  );

  return res.rows.map((r) => r.photo_url);
}

export async function completeDriverTask(
  driverId: string,
  taskId: string,
  photoUrls: string[],
  coords: { latitude: number; longitude: number },
  notes?: string
): Promise<DriverTaskDetail> {
  const client = await getClient();
  let unitId = '';

  try {
    await client.query('BEGIN');

    const unit = await getAuthorizedUnitForDriver(client, driverId, true);
    unitId = unit.unitId;
    if (unit.dutyStatus === DriverStatus.OFF_DUTY) {
      throw new AppError('Start duty before completing collection tasks', 403);
    }

    const taskRes = await client.query<{
      id: string;
      complaint_id: string;
      status: TaskStatus;
    }>(
      `
        SELECT id, complaint_id, status::text AS status
        FROM collection_tasks
        WHERE id = $1 AND collector_unit_id = $2
        FOR UPDATE
      `,
      [taskId, unit.unitId]
    );
    const task = taskRes.rows[0];
    if (!task) {
      throw new AppError('Task not found for your Collector Unit', 404);
    }

    assertValidTaskTransition(task.status, TaskStatus.COMPLETED);

    for (const photoUrl of photoUrls) {
      await client.query(
        `
          INSERT INTO task_evidence (task_id, evidence_type, photo_url, location, captured_at)
          VALUES ($1, 'after_photo', $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, NOW())
        `,
        [taskId, photoUrl, coords.longitude, coords.latitude]
      );
      await client.query(
        `
          INSERT INTO complaint_photos (complaint_id, photo_url, photo_type, uploaded_by_type, uploaded_by_id)
          VALUES ($1, $2, 'completion', 'driver', $3)
        `,
        [task.complaint_id, photoUrl, driverId]
      );
    }

    await client.query(
      `
        UPDATE collection_tasks
        SET status = 'completed', completed_at = NOW(), updated_at = NOW()
        WHERE id = $1
      `,
      [taskId]
    );

    await client.query(
      `
        UPDATE task_sla
        SET completion_met = CASE WHEN completion_deadline IS NOT NULL THEN NOW() <= completion_deadline ELSE true END
        WHERE task_id = $1
      `,
      [taskId]
    );

    const compRes = await client.query<{ citizen_id: string; complaint_number: string }>(
      `
        UPDATE complaints
        SET status = 'awaiting_verification', updated_at = NOW()
        WHERE id = $1
        RETURNING citizen_id, complaint_number
      `,
      [task.complaint_id]
    );

    await client.query(
      `
        UPDATE drivers
        SET total_collections = total_collections + 1, updated_at = NOW()
        WHERE id = $1
      `,
      [driverId]
    );

    await client.query(
      `
        UPDATE collector_units
        SET duty_status = 'available', is_available = true, updated_at = NOW()
        WHERE id = $1
      `,
      [unit.unitId]
    );

    await client.query(
      `
        INSERT INTO task_status_history (task_id, status, changed_by_type, changed_by_id, notes, location)
        VALUES ($1, 'completed', 'driver', $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography)
      `,
      [taskId, driverId, notes ?? 'Collection evidence submitted', coords.longitude, coords.latitude]
    );

    const citizen = compRes.rows[0];
    if (citizen) {
      await client.query(
        `
          INSERT INTO notifications (recipient_type, recipient_id, title, body, type, data)
          VALUES ('citizen', $1, $2, $3, 'verification_needed', $4::jsonb)
        `,
        [
          citizen.citizen_id,
          `Verify collection for ${citizen.complaint_number}`,
          'Waste collection has been completed. Please confirm whether the issue is resolved.',
          JSON.stringify({ complaintId: task.complaint_id, taskId }),
        ]
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  if (unitId) {
    void allocatePendingComplaintsForUnit(unitId);
  }

  const detail = await getDriverTaskDetail(driverId, taskId);
  if (!detail) {
    throw new AppError('Task not found', 404);
  }

  const timeAttack = computeTimeAttackTarget(
    detail.wasteCategory,
    detail.priority,
    detail.distanceKm !== null ? detail.distanceKm * 1000 : null,
    detail.assignedAt ?? detail.createdAt
  );
  const completedWithinTarget = new Date() <= timeAttack.deadlineAt;
  const bonusAwarded = completedWithinTarget ? timeAttack.potentialBonusPoints : 0;

  if (bonusAwarded > 0) {
    await query(
      `
        INSERT INTO driver_incentives (driver_id, task_id, points_awarded, status, reason)
        VALUES ($1, $2, $3, 'confirmed', $4)
      `,
      [
        driverId,
        taskId,
        bonusAwarded,
        `Time Attack bonus (${timeAttack.tier}) completed before deadline`,
      ]
    ).catch(() => {
      // Non-fatal if incentive rule/constraint skips
    });
  }

  const disposalWindow: DisposalWindowInfo = {
    windowMinutes: timeAttack.disposalWindowMinutes,
    deadlineAt: new Date(Date.now() + timeAttack.disposalWindowMinutes * 60000),
    targetLabel: 'Authorized Zonal Waste Disposal & Transfer Station',
    latitude: Number((coords.latitude + 0.012).toFixed(6)),
    longitude: Number((coords.longitude + 0.012).toFixed(6)),
  };

  return {
    ...detail,
    timeAttack,
    bonusAwarded,
    disposalWindow,
  };
}

export async function getDriverTaskHistory(
  driverId: string,
  range: 'today' | 'week' | 'month',
  page: number,
  limit: number
): Promise<{
  items: Array<{
    id: string;
    complaintId: string;
    complaintNumber: string;
    address: string | null;
    wasteCategory: string;
    completedAt: Date;
    complaintStatus: string;
    verificationStatus: 'verified' | 'disputed' | 'pending_verification';
  }>;
  total: number;
  verifiedCount: number;
}> {
  const intervalFilter =
    range === 'today'
      ? "(ct.completed_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date"
      : range === 'week'
        ? "ct.completed_at >= NOW() - INTERVAL '7 days'"
        : "ct.completed_at >= NOW() - INTERVAL '30 days'";

  const whereSql = `
    WHERE (cu.current_driver_id = $1 OR ct.assigned_driver_id = $1)
      AND ct.status = 'completed'
      AND ct.completed_at IS NOT NULL
      AND ${intervalFilter}
  `;

  const [listRes, countRes] = await Promise.all([
    query<{
      id: string;
      complaint_id: string;
      complaint_number: string;
      address: string | null;
      waste_category: string;
      completed_at: Date;
      complaint_status: string;
    }>(
      `
        SELECT
          ct.id,
          ct.complaint_id,
          c.complaint_number,
          c.address,
          c.waste_category::text AS waste_category,
          ct.completed_at,
          c.status::text AS complaint_status
        FROM collection_tasks ct
        JOIN complaints c ON c.id = ct.complaint_id
        LEFT JOIN collector_units cu ON cu.id = ct.collector_unit_id
        ${whereSql}
        ORDER BY ct.completed_at DESC
        LIMIT $2 OFFSET $3
      `,
      [driverId, limit, (page - 1) * limit]
    ),
    query<{ total: string; verified: string }>(
      `
        SELECT
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE c.status IN ('verified', 'closed'))::text AS verified
        FROM collection_tasks ct
        JOIN complaints c ON c.id = ct.complaint_id
        LEFT JOIN collector_units cu ON cu.id = ct.collector_unit_id
        ${whereSql}
      `,
      [driverId]
    ),
  ]);

  return {
    items: listRes.rows.map((r) => ({
      id: r.id,
      complaintId: r.complaint_id,
      complaintNumber: r.complaint_number,
      address: r.address,
      wasteCategory: r.waste_category,
      completedAt: r.completed_at,
      complaintStatus: r.complaint_status,
      verificationStatus:
        r.complaint_status === 'verified' || r.complaint_status === 'closed'
          ? 'verified'
          : r.complaint_status === 'disputed'
            ? 'disputed'
            : 'pending_verification',
    })),
    total: Number(countRes.rows[0]?.total ?? 0),
    verifiedCount: Number(countRes.rows[0]?.verified ?? 0),
  };
}

export async function getDriverFullProfile(driverId: string): Promise<{
  driver: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    licenseNumber: string | null;
    rating: number;
    totalCollections: number;
    thisMonthCollections: number;
    incentivePoints: number;
  };
  unit: DriverUnitInfo | null;
  activeSession: { id: string; startedAt: Date } | null;
  shift: { shiftType: string; startTime: string; endTime: string } | null;
}> {
  const client = await getClient();
  try {
    let unit: DriverUnitInfo | null = null;
    try {
      unit = await getAuthorizedUnitForDriver(client, driverId, false);
    } catch {
      unit = null;
    }

    const [drvRes, monthRes, pointsRes, sessionRes, shiftRes] = await Promise.all([
      query<{
        id: string;
        name: string;
        phone: string;
        email: string | null;
        license_number: string | null;
        rating: string;
        total_collections: number;
      }>(
        `SELECT id, name, phone, email, license_number, rating, total_collections FROM drivers WHERE id = $1`,
        [driverId]
      ),
      query<{ count: string }>(
        `
          SELECT COUNT(*)::text AS count
          FROM collection_tasks ct
          LEFT JOIN collector_units cu ON cu.id = ct.collector_unit_id
          WHERE (cu.current_driver_id = $1 OR ct.assigned_driver_id = $1)
            AND ct.status = 'completed'
            AND ct.completed_at >= DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Kolkata')
        `,
        [driverId]
      ),
      query<{ points: string }>(
        `
          SELECT COALESCE(SUM(points), 0)::text AS points
          FROM driver_incentives
          WHERE driver_id = $1 AND status = 'confirmed'
        `,
        [driverId]
      ),
      query<{ id: string; started_at: Date }>(
        `SELECT id, started_at FROM location_sessions WHERE driver_id = $1 AND is_active = true LIMIT 1`,
        [driverId]
      ),
      query<{ shift_type: string; start_time: string; end_time: string }>(
        `SELECT shift_type::text, start_time::text, end_time::text FROM driver_shifts WHERE driver_id = $1 AND is_active = true LIMIT 1`,
        [driverId]
      ),
    ]);

    const drv = drvRes.rows[0];
    if (!drv) {
      throw new AppError('Driver profile not found', 404);
    }

    return {
      driver: {
        id: drv.id,
        name: drv.name,
        phone: drv.phone,
        email: drv.email,
        licenseNumber: drv.license_number,
        rating: Number(drv.rating),
        totalCollections: Number(drv.total_collections),
        thisMonthCollections: Number(monthRes.rows[0]?.count ?? 0),
        incentivePoints: Number(pointsRes.rows[0]?.points ?? 0),
      },
      unit,
      activeSession: sessionRes.rows[0]
        ? { id: sessionRes.rows[0].id, startedAt: sessionRes.rows[0].started_at }
        : null,
      shift: shiftRes.rows[0]
        ? {
            shiftType: shiftRes.rows[0].shift_type,
            startTime: shiftRes.rows[0].start_time,
            endTime: shiftRes.rows[0].end_time,
          }
        : null,
    };
  } finally {
    client.release();
  }
}
