import { PoolClient } from 'pg';
import { getClient, query } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { hashPassword } from '../../services/auth.service';
import { ActorType, DriverStatus, VehicleType } from '../../types';
import { recordAuditLog } from '../../utils/audit';

export interface NewDriverInput {
  name: string;
  phone: string;
  email: string;
  licenseNumber: string;
  password: string;
}

export interface NewVehicleInput {
  registrationNumber: string;
  vehicleType: VehicleType;
  capacityKg: number;
}

export interface CreateCollectorUnitInput {
  unitCode: string;
  name: string;
  driverId?: string;
  newDriver?: NewDriverInput;
  vehicleId?: string;
  newVehicle?: NewVehicleInput;
  areaIds: string[];
  primaryAreaId?: string;
  notes?: string;
}

export interface CollectorUnitSummary {
  id: string;
  zonalOfficeId: string;
  unitCode: string;
  name: string;
  dutyStatus: DriverStatus;
  isAvailable: boolean;
  isActive: boolean;
  notes: string | null;
  driver: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    licenseNumber: string | null;
    rating: number;
    totalCollections: number;
    isActive: boolean;
  } | null;
  vehicle: {
    id: string;
    registrationNumber: string;
    vehicleType: VehicleType;
    capacityKg: number | null;
    isAvailable: boolean;
    isActive: boolean;
  } | null;
  areas: Array<{
    id: string;
    name: string;
    code: string;
    isPrimary: boolean;
  }>;
  currentLocation: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    recordedAt: Date;
  } | null;
  pendingTasks: number;
  completedTasks: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectorUnitDetail extends CollectorUnitSummary {
  driverHistory: Array<{
    id: string;
    driverId: string;
    driverName: string;
    driverPhone: string;
    assignedAt: Date;
    unassignedAt: Date | null;
    unassignmentReason: string | null;
  }>;
  vehicleHistory: Array<{
    id: string;
    vehicleId: string;
    registrationNumber: string;
    vehicleType: VehicleType;
    assignedAt: Date;
    unassignedAt: Date | null;
    unassignmentReason: string | null;
  }>;
}

async function resolveOrRegisterDriver(
  client: PoolClient,
  zonalOfficeId: string,
  driverId?: string,
  newDriver?: NewDriverInput
): Promise<string> {
  if (newDriver) {
    const passwordHash = await hashPassword(newDriver.password);
    const insertRes = await client.query<{ id: string }>(
      `
        INSERT INTO drivers (zonal_office_id, name, phone, email, license_number, password_hash, is_active)
        VALUES ($1, $2, $3, $4, $5, $6, true)
        RETURNING id
      `,
      [
        zonalOfficeId,
        newDriver.name.trim(),
        newDriver.phone.trim(),
        newDriver.email.trim().toLowerCase(),
        newDriver.licenseNumber.trim(),
        passwordHash,
      ]
    );
    return insertRes.rows[0].id;
  }

  if (!driverId) {
    throw new AppError('Driver selection or registration is required', 400);
  }

  const driverRes = await client.query<{
    id: string;
    zonal_office_id: string;
    is_active: boolean;
  }>(
    `
      SELECT id, zonal_office_id, is_active
      FROM drivers
      WHERE id = $1
      FOR UPDATE
    `,
    [driverId]
  );

  const driver = driverRes.rows[0];
  if (!driver || driver.zonal_office_id !== zonalOfficeId) {
    throw new AppError('Selected driver does not belong to your zonal office', 404);
  }
  if (!driver.is_active) {
    throw new AppError('Selected driver is inactive and cannot be assigned', 400);
  }

  const conflictRes = await client.query<{ collector_unit_id: string }>(
    `
      SELECT collector_unit_id
      FROM collector_unit_driver_history
      WHERE driver_id = $1 AND unassigned_at IS NULL
      LIMIT 1
    `,
    [driverId]
  );
  if (conflictRes.rows[0]) {
    throw new AppError('This driver is already assigned to another active Collector Unit', 409);
  }

  return driver.id;
}

async function resolveOrRegisterVehicle(
  client: PoolClient,
  zonalOfficeId: string,
  vehicleId?: string,
  newVehicle?: NewVehicleInput
): Promise<string> {
  if (newVehicle) {
    const insertRes = await client.query<{ id: string }>(
      `
        INSERT INTO vehicles (zonal_office_id, registration_number, vehicle_type, capacity_kg, is_available, is_active)
        VALUES ($1, $2, $3::vehicle_type_enum, $4, true, true)
        RETURNING id
      `,
      [
        zonalOfficeId,
        newVehicle.registrationNumber.trim().toUpperCase(),
        newVehicle.vehicleType,
        newVehicle.capacityKg,
      ]
    );
    return insertRes.rows[0].id;
  }

  if (!vehicleId) {
    throw new AppError('Vehicle selection or registration is required', 400);
  }

  const vehicleRes = await client.query<{
    id: string;
    zonal_office_id: string;
    is_active: boolean;
  }>(
    `
      SELECT id, zonal_office_id, is_active
      FROM vehicles
      WHERE id = $1
      FOR UPDATE
    `,
    [vehicleId]
  );

  const vehicle = vehicleRes.rows[0];
  if (!vehicle || vehicle.zonal_office_id !== zonalOfficeId) {
    throw new AppError('Selected vehicle does not belong to your zonal office', 404);
  }
  if (!vehicle.is_active) {
    throw new AppError('Selected vehicle is inactive and cannot be assigned', 400);
  }

  const conflictRes = await client.query<{ collector_unit_id: string }>(
    `
      SELECT collector_unit_id
      FROM collector_unit_vehicle_history
      WHERE vehicle_id = $1 AND unassigned_at IS NULL
      LIMIT 1
    `,
    [vehicleId]
  );
  if (conflictRes.rows[0]) {
    throw new AppError('This vehicle is already assigned to another active Collector Unit', 409);
  }

  return vehicle.id;
}

async function verifyZoneAreas(
  client: PoolClient,
  zonalOfficeId: string,
  areaIds: string[]
): Promise<void> {
  const uniqueIds = Array.from(new Set(areaIds));
  const res = await client.query<{ id: string }>(
    `
      SELECT id
      FROM collection_areas
      WHERE id = ANY($1::uuid[]) AND zonal_office_id = $2 AND is_active = true
    `,
    [uniqueIds, zonalOfficeId]
  );

  if (res.rows.length !== uniqueIds.length) {
    throw new AppError(
      'One or more selected collection areas do not exist or are inactive in your zonal office',
      400
    );
  }
}

async function syncUnitAreas(
  client: PoolClient,
  unitId: string,
  areaIds: string[],
  primaryAreaId?: string
): Promise<void> {
  const uniqueIds = Array.from(new Set(areaIds));
  const effectivePrimary =
    primaryAreaId && uniqueIds.includes(primaryAreaId) ? primaryAreaId : uniqueIds[0];

  await client.query(
    `
      UPDATE collector_unit_area_assignments
      SET unassigned_at = NOW()
      WHERE collector_unit_id = $1 AND unassigned_at IS NULL
    `,
    [unitId]
  );

  for (const areaId of uniqueIds) {
    await client.query(
      `
        INSERT INTO collector_unit_area_assignments (collector_unit_id, collection_area_id, is_primary)
        VALUES ($1, $2, $3)
      `,
      [unitId, areaId, areaId === effectivePrimary]
    );
  }
}

const unitSelectSql = `
  SELECT
    cu.id,
    cu.zonal_office_id,
    cu.unit_code,
    cu.name,
    cu.duty_status::text AS duty_status,
    cu.is_available,
    cu.is_active,
    cu.notes,
    cu.created_at,
    cu.updated_at,
    d.id AS driver_id,
    d.name AS driver_name,
    d.phone AS driver_phone,
    d.email AS driver_email,
    d.license_number AS driver_license_number,
    d.rating AS driver_rating,
    d.total_collections AS driver_total_collections,
    d.is_active AS driver_is_active,
    v.id AS vehicle_id,
    v.registration_number AS vehicle_registration_number,
    v.vehicle_type::text AS vehicle_type,
    v.capacity_kg AS vehicle_capacity_kg,
    v.is_available AS vehicle_is_available,
    v.is_active AS vehicle_is_active,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', ca.id,
            'name', ca.name,
            'code', ca.code,
            'isPrimary', cua.is_primary
          )
          ORDER BY cua.is_primary DESC, ca.name ASC
        )
        FROM collector_unit_area_assignments cua
        JOIN collection_areas ca ON ca.id = cua.collection_area_id
        WHERE cua.collector_unit_id = cu.id AND cua.unassigned_at IS NULL
      ),
      '[]'::json
    ) AS areas_json,
    CASE
      WHEN cu.duty_status <> 'off_duty' AND dl.id IS NOT NULL THEN json_build_object(
        'latitude', ST_Y(dl.location::geometry),
        'longitude', ST_X(dl.location::geometry),
        'accuracy', dl.accuracy,
        'recordedAt', dl.recorded_at
      )
      ELSE NULL
    END AS current_location_json,
    (
      SELECT COUNT(*)
      FROM collection_tasks ct
      WHERE (ct.collector_unit_id = cu.id OR (ct.collector_unit_id IS NULL AND ct.assigned_driver_id = cu.current_driver_id))
        AND ct.status IN ('pending', 'assigned', 'en_route', 'arrived', 'in_progress')
    )::int AS pending_tasks,
    (
      SELECT COUNT(*)
      FROM collection_tasks ct
      WHERE (ct.collector_unit_id = cu.id OR (ct.collector_unit_id IS NULL AND ct.assigned_driver_id = cu.current_driver_id))
        AND ct.status = 'completed'
    )::int AS completed_tasks
  FROM collector_units cu
  LEFT JOIN drivers d ON d.id = cu.current_driver_id
  LEFT JOIN vehicles v ON v.id = cu.current_vehicle_id
  LEFT JOIN LATERAL (
    SELECT dl_inner.id, dl_inner.location, dl_inner.accuracy, dl_inner.recorded_at
    FROM driver_locations dl_inner
    WHERE dl_inner.collector_unit_id = cu.id OR dl_inner.driver_id = cu.current_driver_id
    ORDER BY dl_inner.recorded_at DESC
    LIMIT 1
  ) dl ON true
`;

interface UnitRow {
  id: string;
  zonal_office_id: string;
  unit_code: string;
  name: string;
  duty_status: DriverStatus;
  is_available: boolean;
  is_active: boolean;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
  driver_id: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  driver_email: string | null;
  driver_license_number: string | null;
  driver_rating: string | null;
  driver_total_collections: number | null;
  driver_is_active: boolean | null;
  vehicle_id: string | null;
  vehicle_registration_number: string | null;
  vehicle_type: VehicleType | null;
  vehicle_capacity_kg: string | null;
  vehicle_is_available: boolean | null;
  vehicle_is_active: boolean | null;
  areas_json: Array<{ id: string; name: string; code: string; isPrimary: boolean }>;
  current_location_json: {
    latitude: number;
    longitude: number;
    accuracy: number | null;
    recordedAt: Date;
  } | null;
  pending_tasks: number;
  completed_tasks: number;
}

function mapUnitRow(row: UnitRow): CollectorUnitSummary {
  return {
    id: row.id,
    zonalOfficeId: row.zonal_office_id,
    unitCode: row.unit_code,
    name: row.name,
    dutyStatus: row.duty_status,
    isAvailable: row.is_available,
    isActive: row.is_active,
    notes: row.notes,
    driver: row.driver_id
      ? {
          id: row.driver_id,
          name: row.driver_name ?? '',
          phone: row.driver_phone ?? '',
          email: row.driver_email,
          licenseNumber: row.driver_license_number,
          rating: Number(row.driver_rating ?? 5),
          totalCollections: Number(row.driver_total_collections ?? 0),
          isActive: Boolean(row.driver_is_active),
        }
      : null,
    vehicle: row.vehicle_id
      ? {
          id: row.vehicle_id,
          registrationNumber: row.vehicle_registration_number ?? '',
          vehicleType: row.vehicle_type as VehicleType,
          capacityKg: row.vehicle_capacity_kg !== null ? Number(row.vehicle_capacity_kg) : null,
          isAvailable: Boolean(row.vehicle_is_available),
          isActive: Boolean(row.vehicle_is_active),
        }
      : null,
    areas: row.areas_json ?? [],
    currentLocation: row.current_location_json,
    pendingTasks: Number(row.pending_tasks ?? 0),
    completedTasks: Number(row.completed_tasks ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listCollectorUnits(zonalOfficeId: string): Promise<CollectorUnitSummary[]> {
  const res = await query<UnitRow>(
    `${unitSelectSql}
      WHERE cu.zonal_office_id = $1
      ORDER BY cu.is_active DESC, cu.unit_code ASC`,
    [zonalOfficeId]
  );
  return res.rows.map(mapUnitRow);
}

export async function getCollectorUnitDetail(
  zonalOfficeId: string,
  unitId: string
): Promise<CollectorUnitDetail | null> {
  const unitRes = await query<UnitRow>(
    `${unitSelectSql} WHERE cu.id = $1 AND cu.zonal_office_id = $2`,
    [unitId, zonalOfficeId]
  );
  const unitRow = unitRes.rows[0];
  if (!unitRow) {
    return null;
  }

  const [driverHistRes, vehicleHistRes] = await Promise.all([
    query<{
      id: string;
      driver_id: string;
      driver_name: string;
      driver_phone: string;
      assigned_at: Date;
      unassigned_at: Date | null;
      unassignment_reason: string | null;
    }>(
      `
        SELECT
          h.id,
          h.driver_id,
          d.name AS driver_name,
          d.phone AS driver_phone,
          h.assigned_at,
          h.unassigned_at,
          h.unassignment_reason
        FROM collector_unit_driver_history h
        JOIN drivers d ON d.id = h.driver_id
        WHERE h.collector_unit_id = $1
        ORDER BY h.assigned_at DESC
      `,
      [unitId]
    ),
    query<{
      id: string;
      vehicle_id: string;
      registration_number: string;
      vehicle_type: VehicleType;
      assigned_at: Date;
      unassigned_at: Date | null;
      unassignment_reason: string | null;
    }>(
      `
        SELECT
          h.id,
          h.vehicle_id,
          v.registration_number,
          v.vehicle_type::text AS vehicle_type,
          h.assigned_at,
          h.unassigned_at,
          h.unassignment_reason
        FROM collector_unit_vehicle_history h
        JOIN vehicles v ON v.id = h.vehicle_id
        WHERE h.collector_unit_id = $1
        ORDER BY h.assigned_at DESC
      `,
      [unitId]
    ),
  ]);

  return {
    ...mapUnitRow(unitRow),
    driverHistory: driverHistRes.rows.map((h) => ({
      id: h.id,
      driverId: h.driver_id,
      driverName: h.driver_name,
      driverPhone: h.driver_phone,
      assignedAt: h.assigned_at,
      unassignedAt: h.unassigned_at,
      unassignmentReason: h.unassignment_reason,
    })),
    vehicleHistory: vehicleHistRes.rows.map((h) => ({
      id: h.id,
      vehicleId: h.vehicle_id,
      registrationNumber: h.registration_number,
      vehicleType: h.vehicle_type,
      assignedAt: h.assigned_at,
      unassignedAt: h.unassigned_at,
      unassignmentReason: h.unassignment_reason,
    })),
  };
}

export async function listAvailableUnitResources(zonalOfficeId: string): Promise<{
  drivers: Array<{ id: string; name: string; phone: string; email: string | null; licenseNumber: string | null }>;
  vehicles: Array<{ id: string; registrationNumber: string; vehicleType: VehicleType; capacityKg: number | null }>;
}> {
  const [driversRes, vehiclesRes] = await Promise.all([
    query<{ id: string; name: string; phone: string; email: string | null; license_number: string | null }>(
      `
        SELECT d.id, d.name, d.phone, d.email, d.license_number
        FROM drivers d
        WHERE d.zonal_office_id = $1
          AND d.is_active = true
          AND NOT EXISTS (
            SELECT 1 FROM collector_unit_driver_history h
            WHERE h.driver_id = d.id AND h.unassigned_at IS NULL
          )
        ORDER BY d.name ASC
      `,
      [zonalOfficeId]
    ),
    query<{ id: string; registration_number: string; vehicle_type: VehicleType; capacity_kg: string | null }>(
      `
        SELECT v.id, v.registration_number, v.vehicle_type::text AS vehicle_type, v.capacity_kg
        FROM vehicles v
        WHERE v.zonal_office_id = $1
          AND v.is_active = true
          AND NOT EXISTS (
            SELECT 1 FROM collector_unit_vehicle_history h
            WHERE h.vehicle_id = v.id AND h.unassigned_at IS NULL
          )
        ORDER BY v.registration_number ASC
      `,
      [zonalOfficeId]
    ),
  ]);

  return {
    drivers: driversRes.rows.map((d) => ({
      id: d.id,
      name: d.name,
      phone: d.phone,
      email: d.email,
      licenseNumber: d.license_number,
    })),
    vehicles: vehiclesRes.rows.map((v) => ({
      id: v.id,
      registrationNumber: v.registration_number,
      vehicleType: v.vehicle_type,
      capacityKg: v.capacity_kg !== null ? Number(v.capacity_kg) : null,
    })),
  };
}

export async function createCollectorUnit(
  zonalOfficeId: string,
  officerId: string,
  input: CreateCollectorUnitInput,
  ipAddress?: string
): Promise<CollectorUnitDetail> {
  const client = await getClient();
  let unitId: string;

  try {
    await client.query('BEGIN');

    let resolvedAreaIds = input.areaIds;
    if (resolvedAreaIds.length === 0) {
      const defaultAreas = await client.query<{ id: string }>(
        `SELECT id FROM collection_areas WHERE zonal_office_id = $1 AND is_active = true ORDER BY created_at ASC`,
        [zonalOfficeId]
      );
      resolvedAreaIds = defaultAreas.rows.map((r) => r.id);
    }
    if (resolvedAreaIds.length > 0) {
      await verifyZoneAreas(client, zonalOfficeId, resolvedAreaIds);
    }
    const driverId = await resolveOrRegisterDriver(
      client,
      zonalOfficeId,
      input.driverId,
      input.newDriver
    );
    const vehicleId = await resolveOrRegisterVehicle(
      client,
      zonalOfficeId,
      input.vehicleId,
      input.newVehicle
    );

    const unitRes = await client.query<{ id: string }>(
      `
        INSERT INTO collector_units (
          zonal_office_id,
          unit_code,
          name,
          current_driver_id,
          current_vehicle_id,
          duty_status,
          is_available,
          is_active,
          notes
        )
        VALUES ($1, $2, $3, $4, $5, 'off_duty', false, true, $6)
        RETURNING id
      `,
      [
        zonalOfficeId,
        input.unitCode.trim().toUpperCase(),
        input.name.trim(),
        driverId,
        vehicleId,
        input.notes?.trim() || null,
      ]
    );
    unitId = unitRes.rows[0].id;

    await client.query(
      `
        INSERT INTO collector_unit_driver_history (collector_unit_id, driver_id, assigned_by_type, assigned_by_id)
        VALUES ($1, $2, 'office_user', $3)
      `,
      [unitId, driverId, officerId]
    );

    await client.query(
      `
        INSERT INTO collector_unit_vehicle_history (collector_unit_id, vehicle_id, assigned_by_type, assigned_by_id)
        VALUES ($1, $2, 'office_user', $3)
      `,
      [unitId, vehicleId, officerId]
    );

    if (resolvedAreaIds.length > 0) {
      await syncUnitAreas(client, unitId, resolvedAreaIds, input.primaryAreaId);
    }

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'collector_unit.created',
      entityType: 'collector_unit',
      entityId: unitId,
      newData: {
        unitCode: input.unitCode.trim().toUpperCase(),
        name: input.name.trim(),
        driverId,
        vehicleId,
        areaIds: resolvedAreaIds,
      },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const detail = await getCollectorUnitDetail(zonalOfficeId, unitId);
  if (!detail) {
    throw new AppError('Collector Unit not found after creation', 404);
  }
  return detail;
}

export async function updateCollectorUnit(
  zonalOfficeId: string,
  officerId: string,
  unitId: string,
  input: {
    name?: string;
    unitCode?: string;
    isActive?: boolean;
    isAvailable?: boolean;
    notes?: string | null;
  },
  ipAddress?: string
): Promise<CollectorUnitDetail> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const existingRes = await client.query<{
      id: string;
      name: string;
      unit_code: string;
      is_active: boolean;
      is_available: boolean;
      duty_status: DriverStatus;
      notes: string | null;
    }>(
      `
        SELECT id, name, unit_code, is_active, is_available, duty_status::text AS duty_status, notes
        FROM collector_units
        WHERE id = $1 AND zonal_office_id = $2
        FOR UPDATE
      `,
      [unitId, zonalOfficeId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('Collector Unit not found in your zonal office', 404);
    }

    const nextActive = input.isActive ?? existing.is_active;
    const nextAvailable = nextActive ? (input.isAvailable ?? existing.is_available) : false;
    const nextDutyStatus = nextActive ? existing.duty_status : DriverStatus.OFF_DUTY;

    await client.query(
      `
        UPDATE collector_units
        SET name = $1,
            unit_code = $2,
            is_active = $3,
            is_available = $4,
            duty_status = $5::driver_status_enum,
            notes = $6,
            updated_at = NOW()
        WHERE id = $7 AND zonal_office_id = $8
      `,
      [
        input.name?.trim() ?? existing.name,
        input.unitCode?.trim().toUpperCase() ?? existing.unit_code,
        nextActive,
        nextAvailable,
        nextDutyStatus,
        input.notes === undefined ? existing.notes : input.notes,
        unitId,
        zonalOfficeId,
      ]
    );

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'collector_unit.updated',
      entityType: 'collector_unit',
      entityId: unitId,
      oldData: {
        name: existing.name,
        unitCode: existing.unit_code,
        isActive: existing.is_active,
        isAvailable: existing.is_available,
      },
      newData: {
        name: input.name?.trim() ?? existing.name,
        unitCode: input.unitCode?.trim().toUpperCase() ?? existing.unit_code,
        isActive: nextActive,
        isAvailable: nextAvailable,
      },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const detail = await getCollectorUnitDetail(zonalOfficeId, unitId);
  if (!detail) {
    throw new AppError('Collector Unit not found', 404);
  }
  return detail;
}

export async function replaceUnitDriver(
  zonalOfficeId: string,
  officerId: string,
  unitId: string,
  input: { driverId?: string; newDriver?: NewDriverInput; reason: string },
  ipAddress?: string
): Promise<CollectorUnitDetail> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const unitRes = await client.query<{ id: string; current_driver_id: string | null }>(
      `
        SELECT id, current_driver_id
        FROM collector_units
        WHERE id = $1 AND zonal_office_id = $2
        FOR UPDATE
      `,
      [unitId, zonalOfficeId]
    );
    const unit = unitRes.rows[0];
    if (!unit) {
      throw new AppError('Collector Unit not found in your zonal office', 404);
    }

    if (input.driverId && input.driverId === unit.current_driver_id) {
      throw new AppError('This driver is already assigned to this Collector Unit', 400);
    }

    const newDriverId = await resolveOrRegisterDriver(
      client,
      zonalOfficeId,
      input.driverId,
      input.newDriver
    );

    await client.query(
      `
        UPDATE collector_unit_driver_history
        SET unassigned_at = NOW(),
            unassignment_reason = $1
        WHERE collector_unit_id = $2 AND unassigned_at IS NULL
      `,
      [input.reason.trim(), unitId]
    );

    await client.query(
      `
        INSERT INTO collector_unit_driver_history (collector_unit_id, driver_id, assigned_by_type, assigned_by_id)
        VALUES ($1, $2, 'office_user', $3)
      `,
      [unitId, newDriverId, officerId]
    );

    await client.query(
      `
        UPDATE collector_units
        SET current_driver_id = $1, updated_at = NOW()
        WHERE id = $2
      `,
      [newDriverId, unitId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'collector_unit.driver_replaced',
      entityType: 'collector_unit',
      entityId: unitId,
      oldData: { driverId: unit.current_driver_id },
      newData: { driverId: newDriverId, reason: input.reason.trim() },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const detail = await getCollectorUnitDetail(zonalOfficeId, unitId);
  if (!detail) {
    throw new AppError('Collector Unit not found', 404);
  }
  return detail;
}

export async function replaceUnitVehicle(
  zonalOfficeId: string,
  officerId: string,
  unitId: string,
  input: { vehicleId?: string; newVehicle?: NewVehicleInput; reason: string },
  ipAddress?: string
): Promise<CollectorUnitDetail> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const unitRes = await client.query<{ id: string; current_vehicle_id: string | null }>(
      `
        SELECT id, current_vehicle_id
        FROM collector_units
        WHERE id = $1 AND zonal_office_id = $2
        FOR UPDATE
      `,
      [unitId, zonalOfficeId]
    );
    const unit = unitRes.rows[0];
    if (!unit) {
      throw new AppError('Collector Unit not found in your zonal office', 404);
    }

    if (input.vehicleId && input.vehicleId === unit.current_vehicle_id) {
      throw new AppError('This vehicle is already assigned to this Collector Unit', 400);
    }

    const newVehicleId = await resolveOrRegisterVehicle(
      client,
      zonalOfficeId,
      input.vehicleId,
      input.newVehicle
    );

    await client.query(
      `
        UPDATE collector_unit_vehicle_history
        SET unassigned_at = NOW(),
            unassignment_reason = $1
        WHERE collector_unit_id = $2 AND unassigned_at IS NULL
      `,
      [input.reason.trim(), unitId]
    );

    await client.query(
      `
        INSERT INTO collector_unit_vehicle_history (collector_unit_id, vehicle_id, assigned_by_type, assigned_by_id)
        VALUES ($1, $2, 'office_user', $3)
      `,
      [unitId, newVehicleId, officerId]
    );

    await client.query(
      `
        UPDATE collector_units
        SET current_vehicle_id = $1, updated_at = NOW()
        WHERE id = $2
      `,
      [newVehicleId, unitId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'collector_unit.vehicle_replaced',
      entityType: 'collector_unit',
      entityId: unitId,
      oldData: { vehicleId: unit.current_vehicle_id },
      newData: { vehicleId: newVehicleId, reason: input.reason.trim() },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const detail = await getCollectorUnitDetail(zonalOfficeId, unitId);
  if (!detail) {
    throw new AppError('Collector Unit not found', 404);
  }
  return detail;
}

export async function updateUnitAreas(
  zonalOfficeId: string,
  officerId: string,
  unitId: string,
  areaIds: string[],
  primaryAreaId?: string,
  ipAddress?: string
): Promise<CollectorUnitDetail> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const unitRes = await client.query<{ id: string; current_driver_id: string | null }>(
      `SELECT id, current_driver_id FROM collector_units WHERE id = $1 AND zonal_office_id = $2 FOR UPDATE`,
      [unitId, zonalOfficeId]
    );
    const unitRow = unitRes.rows[0];
    if (!unitRow) {
      throw new AppError('Collector Unit not found in your zonal office', 404);
    }

    await verifyZoneAreas(client, zonalOfficeId, areaIds);
    await syncUnitAreas(client, unitId, areaIds, primaryAreaId);

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'collector_unit.areas_updated',
      entityType: 'collector_unit',
      entityId: unitId,
      newData: { areaIds, primaryAreaId: primaryAreaId ?? areaIds[0] },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const detail = await getCollectorUnitDetail(zonalOfficeId, unitId);
  if (!detail) {
    throw new AppError('Collector Unit not found', 404);
  }
  return detail;
}

/**
 * Safely deactivates and unassigns a registered driver from a Zonal Office,
 * blocking removal if they currently have active in-progress tasks.
 */
export async function removeDriverFromZone(
  zonalOfficeId: string,
  officerId: string,
  driverId: string,
  reason = 'Removed by Zonal Office',
  ipAddress?: string
): Promise<{ driverId: string; removed: true }> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const driverRes = await client.query<{ id: string; zonal_office_id: string; is_active: boolean }>(
      `SELECT id, zonal_office_id, is_active FROM drivers WHERE id = $1 FOR UPDATE`,
      [driverId]
    );
    const driver = driverRes.rows[0];
    if (!driver || driver.zonal_office_id !== zonalOfficeId) {
      throw new AppError('Driver not found in your zonal office', 404);
    }

    const activeTaskRes = await client.query<{ id: string }>(
      `
        SELECT ct.id
        FROM collection_tasks ct
        WHERE ct.assigned_driver_id = $1
          AND ct.status IN ('assigned', 'en_route', 'arrived', 'in_progress')
        LIMIT 1
      `,
      [driverId]
    );
    if (activeTaskRes.rows[0]) {
      throw new AppError(
        'Cannot remove a driver who has active in-progress collection tasks',
        409
      );
    }

    await client.query(
      `UPDATE location_sessions SET is_active = false, ended_at = COALESCE(ended_at, NOW()) WHERE driver_id = $1 AND is_active = true`,
      [driverId]
    );

    await client.query(
      `
        UPDATE collector_units
        SET current_driver_id = NULL, duty_status = 'off_duty', is_available = false, updated_at = NOW()
        WHERE current_driver_id = $1 AND zonal_office_id = $2
      `,
      [driverId, zonalOfficeId]
    );

    await client.query(
      `
        UPDATE collector_unit_driver_history
        SET unassigned_at = NOW(), unassignment_reason = $2
        WHERE driver_id = $1 AND unassigned_at IS NULL
      `,
      [driverId, reason]
    );

    await client.query(
      `UPDATE drivers SET is_active = false, updated_at = NOW() WHERE id = $1`,
      [driverId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'driver.removed',
      entityType: 'driver',
      entityId: driverId,
      newData: { isActive: false, reason },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
    return { driverId, removed: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Deactivates a Collector Unit in the Zonal Office and closes active driver/vehicle assignments.
 */
export async function deactivateCollectorUnit(
  zonalOfficeId: string,
  officerId: string,
  unitId: string,
  reason = 'Deactivated by Zonal Office',
  ipAddress?: string
): Promise<{ unitId: string; deactivated: true }> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const unitRes = await client.query<{ id: string; current_driver_id: string | null }>(
      `SELECT id, current_driver_id FROM collector_units WHERE id = $1 AND zonal_office_id = $2 FOR UPDATE`,
      [unitId, zonalOfficeId]
    );
    const unitRow = unitRes.rows[0];
    if (!unitRow) {
      throw new AppError('Collector Unit not found in your zonal office', 404);
    }

    const activeTaskRes = await client.query<{ id: string }>(
      `
        SELECT id FROM collection_tasks
        WHERE collector_unit_id = $1
          AND status IN ('assigned', 'en_route', 'arrived', 'in_progress')
        LIMIT 1
      `,
      [unitId]
    );
    if (activeTaskRes.rows[0]) {
      throw new AppError(
        'Cannot remove a Collector Unit that has active in-progress tasks',
        409
      );
    }

    await client.query(
      `UPDATE collector_unit_driver_history SET unassigned_at = NOW(), unassignment_reason = $2 WHERE collector_unit_id = $1 AND unassigned_at IS NULL`,
      [unitId, reason]
    );
    await client.query(
      `UPDATE collector_unit_vehicle_history SET unassigned_at = NOW(), unassignment_reason = $2 WHERE collector_unit_id = $1 AND unassigned_at IS NULL`,
      [unitId, reason]
    );
    await client.query(
      `
        UPDATE collector_units
        SET is_active = false, is_available = false, duty_status = 'off_duty',
            current_driver_id = NULL, current_vehicle_id = NULL, updated_at = NOW()
        WHERE id = $1
      `,
      [unitId]
    );

    if (unitRow.current_driver_id) {
      await client.query(
        `UPDATE location_sessions SET is_active = false, ended_at = COALESCE(ended_at, NOW()) WHERE driver_id = $1 AND is_active = true`,
        [unitRow.current_driver_id]
      );
      await client.query(
        `
          UPDATE drivers
          SET is_active = false, updated_at = NOW()
          WHERE id = $1
            AND NOT EXISTS (
              SELECT 1 FROM collector_units
              WHERE current_driver_id = $1 AND is_active = true AND id <> $2
            )
        `,
        [unitRow.current_driver_id, unitId]
      );
    }

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'collector_unit.deactivated',
      entityType: 'collector_unit',
      entityId: unitId,
      newData: { isActive: false, reason },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
    return { unitId, deactivated: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
