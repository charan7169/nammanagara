import path from 'path';
import { getClient, query } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { hashPassword } from '../../services/auth.service';
import { ActorType, OfficeUserRole } from '../../types';
import { recordAuditLog } from '../../utils/audit';
import { hardDeleteDriver } from '../../utils/accountCleanup';
import { tryAllocateComplaint } from '../allocation/allocation.service';
import { normalizeRingCoordinates } from './admin.validation';

export async function getAdminDashboardData() {
  const [
    summaryRes,
    dailyTrendsRes,
    monthlyTrendsRes,
    zonePerfRes,
    categoryDistRes,
    recentAuditRes,
    healthRes,
  ] = await Promise.all([
    query<{
      total_citizens: string;
      total_zones: string;
      total_units: string;
      active_units: string;
      total_vehicles: string;
      total_complaints: string;
      pending_complaints: string;
      resolved_complaints: string;
      disputed_complaints: string;
    }>(`
      SELECT
        (SELECT COUNT(*) FROM citizens)::text AS total_citizens,
        (SELECT COUNT(*) FROM zonal_offices)::text AS total_zones,
        (SELECT COUNT(*) FROM collector_units)::text AS total_units,
        (SELECT COUNT(*) FROM collector_units WHERE is_active = true)::text AS active_units,
        (SELECT COUNT(*) FROM vehicles)::text AS total_vehicles,
        (SELECT COUNT(*) FROM complaints)::text AS total_complaints,
        (SELECT COUNT(*) FROM complaints WHERE status IN ('submitted', 'assigned', 'driver_en_route', 'collecting', 'awaiting_verification', 'reopened'))::text AS pending_complaints,
        (SELECT COUNT(*) FROM complaints WHERE status IN ('completed', 'verified', 'closed'))::text AS resolved_complaints,
        (SELECT COUNT(*) FROM complaints WHERE status = 'disputed')::text AS disputed_complaints
    `),
    query<{ day: string; count: string }>(`
      SELECT
        TO_CHAR((created_at AT TIME ZONE 'Asia/Kolkata')::date, 'YYYY-MM-DD') AS day,
        COUNT(*)::text AS count
      FROM complaints
      WHERE created_at >= NOW() - INTERVAL '14 days'
      GROUP BY 1
      ORDER BY 1 ASC
    `),
    query<{ month: string; count: string }>(`
      SELECT
        TO_CHAR(DATE_TRUNC('month', created_at AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM') AS month,
        COUNT(*)::text AS count
      FROM complaints
      WHERE created_at >= NOW() - INTERVAL '6 months'
      GROUP BY 1
      ORDER BY 1 ASC
    `),
    query<{
      id: string;
      name: string;
      code: string;
      is_active: boolean;
      total_complaints: string;
      resolved_complaints: string;
      disputed_complaints: string;
      unit_count: string;
    }>(`
      SELECT
        zo.id,
        zo.name,
        zo.code,
        zo.is_active,
        COUNT(DISTINCT c.id)::text AS total_complaints,
        COUNT(DISTINCT c.id) FILTER (WHERE c.status IN ('completed', 'verified', 'closed'))::text AS resolved_complaints,
        COUNT(DISTINCT c.id) FILTER (WHERE c.status = 'disputed')::text AS disputed_complaints,
        (SELECT COUNT(*) FROM collector_units cu WHERE cu.zonal_office_id = zo.id AND cu.is_active = true)::text AS unit_count
      FROM zonal_offices zo
      LEFT JOIN complaints c ON c.zonal_office_id = zo.id
      GROUP BY zo.id, zo.name, zo.code, zo.is_active
      ORDER BY total_complaints DESC, zo.name ASC
    `),
    query<{ waste_category: string; count: string }>(`
      SELECT waste_category::text AS waste_category, COUNT(*)::text AS count
      FROM complaints
      GROUP BY waste_category
      ORDER BY count DESC
    `),
    query<{
      id: string;
      actor_type: string;
      actor_id: string | null;
      action: string;
      entity_type: string;
      entity_id: string | null;
      created_at: Date;
    }>(`
      SELECT id, actor_type::text, actor_id, action, entity_type, entity_id, created_at
      FROM audit_logs
      ORDER BY created_at DESC
      LIMIT 10
    `),
    query<{ server_time: Date; postgis_version: string }>(`
      SELECT NOW() AS server_time, PostGIS_Version() AS postgis_version
    `),
  ]);

  const s = summaryRes.rows[0];
  const totalComplaints = Number(s?.total_complaints ?? 0);
  const resolvedComplaints = Number(s?.resolved_complaints ?? 0);
  const resolutionPercentage =
    totalComplaints > 0 ? Number(((resolvedComplaints / totalComplaints) * 100).toFixed(1)) : 0;

  return {
    metrics: {
      totalCitizens: Number(s?.total_citizens ?? 0),
      totalZonalOffices: Number(s?.total_zones ?? 0),
      totalCollectorUnits: Number(s?.total_units ?? 0),
      activeCollectorUnits: Number(s?.active_units ?? 0),
      totalVehicles: Number(s?.total_vehicles ?? 0),
      totalComplaints,
      pendingComplaints: Number(s?.pending_complaints ?? 0),
      resolvedComplaints,
      disputedComplaints: Number(s?.disputed_complaints ?? 0),
      resolutionPercentage,
    },
    dailyTrends: dailyTrendsRes.rows.map((r) => ({ day: r.day, count: Number(r.count) })),
    monthlyTrends: monthlyTrendsRes.rows.map((r) => ({ month: r.month, count: Number(r.count) })),
    zonePerformance: zonePerfRes.rows.map((z) => ({
      id: z.id,
      name: z.name,
      code: z.code,
      isActive: z.is_active,
      totalComplaints: Number(z.total_complaints),
      resolvedComplaints: Number(z.resolved_complaints),
      disputedComplaints: Number(z.disputed_complaints),
      unitCount: Number(z.unit_count),
    })),
    categoryDistribution: categoryDistRes.rows.map((c) => ({
      wasteCategory: c.waste_category,
      count: Number(c.count),
    })),
    recentActivities: recentAuditRes.rows.map((a) => ({
      id: a.id,
      actorType: a.actor_type,
      actorId: a.actor_id,
      action: a.action,
      entityType: a.entity_type,
      entityId: a.entity_id,
      createdAt: a.created_at,
    })),
    systemHealth: {
      database: 'connected',
      postgisVersion: healthRes.rows[0]?.postgis_version ?? 'installed',
      serverTime: healthRes.rows[0]?.server_time ?? new Date(),
      uptimeSeconds: Math.floor(process.uptime()),
    },
  };
}

async function validateNonOverlappingZonePolygon(
  coordinates: Array<[number, number] | { lat: number; lng: number }>,
  excludeZoneId?: string
): Promise<string> {
  const ring = normalizeRingCoordinates(coordinates);
  if (ring.length < 4) {
    throw new AppError('Zonal boundary requires at least 3 distinct vertices', 400);
  }
  const geoJson = JSON.stringify({ type: 'Polygon', coordinates: [ring] });

  const validRes = await query<{ is_valid: boolean; reason: string }>(
    `
      SELECT
        ST_IsValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) AS is_valid,
        ST_IsValidReason(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) AS reason
    `,
    [geoJson]
  );
  if (!validRes.rows[0]?.is_valid) {
    throw new AppError(
      `Invalid geographical boundary: ${validRes.rows[0]?.reason ?? 'malformed polygon'}`,
      400
    );
  }

  // Allow minor outer-edge circle overlap (< 25% of new zone area), block major duplicate zones
  const overlapRes = await query<{ id: string; name: string; code: string }>(
    `
      SELECT id, name, code
      FROM zonal_offices
      WHERE is_active = true
        AND jurisdiction_polygon IS NOT NULL
        ${excludeZoneId ? 'AND id <> $2' : ''}
        AND ST_Intersects(
          jurisdiction_polygon::geometry,
          ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)
        )
        AND ST_Area(
          ST_Intersection(
            jurisdiction_polygon::geometry,
            ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)
          )::geography
        ) > (
          0.25 * GREATEST(
            ST_Area(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)::geography),
            1
          )
        )
      LIMIT 1
    `,
    excludeZoneId ? [geoJson, excludeZoneId] : [geoJson]
  );

  if (overlapRes.rows[0]) {
    throw new AppError(
      `Geographical boundary overlaps with existing Zonal Office ${overlapRes.rows[0].name} (${overlapRes.rows[0].code})`,
      409
    );
  }

  return geoJson;
}

export async function listZonalOffices() {
  const res = await query<{
    id: string;
    name: string;
    code: string;
    address: string;
    city: string;
    state: string;
    phone: string | null;
    email: string | null;
    is_active: boolean;
    geojson: { coordinates?: number[][][] } | null;
    staff_count: string;
    unit_count: string;
    vehicle_count: string;
    complaint_count: string;
    created_at: Date;
    updated_at: Date;
  }>(`
    SELECT
      zo.id, zo.name, zo.code, zo.address, zo.city, zo.state, zo.phone, zo.email, zo.is_active,
      ST_AsGeoJSON(zo.jurisdiction_polygon::geometry)::json AS geojson,
      (SELECT COUNT(*) FROM office_users ou WHERE ou.zonal_office_id = zo.id AND ou.is_active = true)::text AS staff_count,
      (SELECT COUNT(*) FROM collector_units cu WHERE cu.zonal_office_id = zo.id AND cu.is_active = true)::text AS unit_count,
      (SELECT COUNT(*) FROM vehicles v WHERE v.zonal_office_id = zo.id AND v.is_active = true)::text AS vehicle_count,
      (SELECT COUNT(*) FROM complaints c WHERE c.zonal_office_id = zo.id)::text AS complaint_count,
      zo.created_at, zo.updated_at
    FROM zonal_offices zo
    ORDER BY zo.is_active DESC, zo.name ASC
  `);

  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    code: r.code,
    address: r.address,
    city: r.city,
    state: r.state,
    phone: r.phone,
    email: r.email,
    isActive: r.is_active,
    boundary: (r.geojson?.coordinates?.[0] ?? []).map(([lng, lat]) => ({
      lat: Number(lat),
      lng: Number(lng),
    })),
    staffCount: Number(r.staff_count),
    unitCount: Number(r.unit_count),
    vehicleCount: Number(r.vehicle_count),
    complaintCount: Number(r.complaint_count),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function getZonalOfficeDetail(zoneId: string) {
  const [zoneRes, staffRes, areasRes, unitsRes, vehiclesRes, statsRes] = await Promise.all([
    query<{
      id: string;
      name: string;
      code: string;
      address: string;
      city: string;
      state: string;
      phone: string | null;
      email: string | null;
      is_active: boolean;
      geojson: { coordinates?: number[][][] } | null;
      created_at: Date;
      updated_at: Date;
    }>(
      `
        SELECT id, name, code, address, city, state, phone, email, is_active,
               ST_AsGeoJSON(jurisdiction_polygon::geometry)::json AS geojson,
               created_at, updated_at
        FROM zonal_offices WHERE id = $1
      `,
      [zoneId]
    ),
    query<{ id: string; name: string; email: string; role: string; is_active: boolean; created_at: Date }>(
      `SELECT id, name, email, role::text AS role, is_active, created_at FROM office_users WHERE zonal_office_id = $1 ORDER BY role ASC, name ASC`,
      [zoneId]
    ),
    query<{
      id: string;
      name: string;
      code: string;
      ward_number: string | null;
      is_active: boolean;
      geojson: { coordinates?: number[][][] } | null;
    }>(
      `SELECT id, name, code, ward_number, is_active, ST_AsGeoJSON(boundary::geometry)::json AS geojson FROM collection_areas WHERE zonal_office_id = $1 ORDER BY name ASC`,
      [zoneId]
    ),
    query<{
      id: string;
      unit_code: string;
      name: string;
      duty_status: string;
      is_active: boolean;
      driver_name: string | null;
      vehicle_reg: string | null;
    }>(
      `
        SELECT cu.id, cu.unit_code, cu.name, cu.duty_status::text AS duty_status, cu.is_active,
               d.name AS driver_name, v.registration_number AS vehicle_reg
        FROM collector_units cu
        LEFT JOIN drivers d ON d.id = cu.current_driver_id
        LEFT JOIN vehicles v ON v.id = cu.current_vehicle_id
        WHERE cu.zonal_office_id = $1
        ORDER BY cu.unit_code ASC
      `,
      [zoneId]
    ),
    query<{
      id: string;
      registration_number: string;
      vehicle_type: string;
      capacity_kg: string | null;
      is_available: boolean;
      is_active: boolean;
    }>(
      `SELECT id, registration_number, vehicle_type::text AS vehicle_type, capacity_kg, is_available, is_active FROM vehicles WHERE zonal_office_id = $1 ORDER BY registration_number ASC`,
      [zoneId]
    ),
    query<{ total: string; pending: string; resolved: string; disputed: string }>(
      `
        SELECT
          COUNT(*)::text AS total,
          COUNT(*) FILTER (WHERE status IN ('submitted', 'assigned', 'driver_en_route', 'collecting', 'awaiting_verification', 'reopened'))::text AS pending,
          COUNT(*) FILTER (WHERE status IN ('completed', 'verified', 'closed'))::text AS resolved,
          COUNT(*) FILTER (WHERE status = 'disputed')::text AS disputed
        FROM complaints WHERE zonal_office_id = $1
      `,
      [zoneId]
    ),
  ]);

  const z = zoneRes.rows[0];
  if (!z) return null;

  return {
    office: {
      id: z.id,
      name: z.name,
      code: z.code,
      address: z.address,
      city: z.city,
      state: z.state,
      phone: z.phone,
      email: z.email,
      isActive: z.is_active,
      boundary: (z.geojson?.coordinates?.[0] ?? []).map(([lng, lat]) => ({
        lat: Number(lat),
        lng: Number(lng),
      })),
      createdAt: z.created_at,
      updatedAt: z.updated_at,
    },
    staff: staffRes.rows.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      role: s.role,
      isActive: s.is_active,
      createdAt: s.created_at,
    })),
    collectionAreas: areasRes.rows.map((a) => ({
      id: a.id,
      name: a.name,
      code: a.code,
      wardNumber: a.ward_number,
      isActive: a.is_active,
      boundary: (a.geojson?.coordinates?.[0] ?? []).map(([lng, lat]) => ({
        lat: Number(lat),
        lng: Number(lng),
      })),
    })),
    collectorUnits: unitsRes.rows.map((u) => ({
      id: u.id,
      unitCode: u.unit_code,
      name: u.name,
      dutyStatus: u.duty_status,
      isActive: u.is_active,
      driverName: u.driver_name,
      vehicleReg: u.vehicle_reg,
    })),
    vehicles: vehiclesRes.rows.map((v) => ({
      id: v.id,
      registrationNumber: v.registration_number,
      vehicleType: v.vehicle_type,
      capacityKg: v.capacity_kg !== null ? Number(v.capacity_kg) : null,
      isAvailable: v.is_available,
      isActive: v.is_active,
    })),
    complaintStats: {
      total: Number(statsRes.rows[0]?.total ?? 0),
      pending: Number(statsRes.rows[0]?.pending ?? 0),
      resolved: Number(statsRes.rows[0]?.resolved ?? 0),
      disputed: Number(statsRes.rows[0]?.disputed ?? 0),
    },
  };
}

export async function createZonalOffice(
  adminId: string,
  input: {
    name: string;
    code: string;
    address: string;
    city: string;
    state: string;
    phone?: string | null;
    email?: string | null;
    coordinates?: Array<[number, number] | { lat: number; lng: number }>;
    initialManager?: { name: string; email: string; password: string };
  },
  ipAddress?: string
) {
  const geoJson = input.coordinates
    ? await validateNonOverlappingZonePolygon(input.coordinates)
    : null;

  const client = await getClient();
  let zoneId = '';

  try {
    await client.query('BEGIN');

    const insertRes = await client.query<{ id: string }>(
      `
        INSERT INTO zonal_offices (
          name, code, address, city, state, phone, email, jurisdiction_polygon, created_by, is_active
        )
        VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          ${geoJson ? 'ST_SetSRID(ST_GeomFromGeoJSON($8), 4326)::geography' : 'NULL'},
          $${geoJson ? 9 : 8},
          true
        )
        RETURNING id
      `,
      geoJson
        ? [
            input.name.trim(),
            input.code.trim().toUpperCase(),
            input.address.trim(),
            input.city.trim(),
            input.state.trim(),
            input.phone?.trim() || null,
            input.email?.trim().toLowerCase() || null,
            geoJson,
            adminId,
          ]
        : [
            input.name.trim(),
            input.code.trim().toUpperCase(),
            input.address.trim(),
            input.city.trim(),
            input.state.trim(),
            input.phone?.trim() || null,
            input.email?.trim().toLowerCase() || null,
            adminId,
          ]
    );
    zoneId = insertRes.rows[0].id;

    if (input.initialManager) {
      const pwHash = await hashPassword(input.initialManager.password);
      await client.query(
        `
          INSERT INTO office_users (zonal_office_id, name, email, password_hash, role, is_active)
          VALUES ($1, $2, $3, $4, 'manager', true)
        `,
        [
          zoneId,
          input.initialManager.name.trim(),
          input.initialManager.email.trim().toLowerCase(),
          pwHash,
        ]
      );
    }

    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action: 'zonal_office.created',
      entityType: 'zonal_office',
      entityId: zoneId,
      newData: {
        name: input.name.trim(),
        code: input.code.trim().toUpperCase(),
        hasInitialManager: Boolean(input.initialManager),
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

  return getZonalOfficeDetail(zoneId);
}

export async function updateZonalOffice(
  adminId: string,
  zoneId: string,
  input: {
    name?: string;
    address?: string;
    city?: string;
    state?: string;
    phone?: string | null;
    email?: string | null;
    isActive?: boolean;
    coordinates?: Array<[number, number] | { lat: number; lng: number }>;
  },
  ipAddress?: string
) {
  const geoJson = input.coordinates
    ? await validateNonOverlappingZonePolygon(input.coordinates, zoneId)
    : undefined;

  const client = await getClient();

  try {
    await client.query('BEGIN');

    const existingRes = await client.query<{
      id: string;
      name: string;
      address: string;
      city: string;
      state: string;
      phone: string | null;
      email: string | null;
      is_active: boolean;
    }>(
      `SELECT id, name, address, city, state, phone, email, is_active FROM zonal_offices WHERE id = $1 FOR UPDATE`,
      [zoneId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('Zonal Office not found', 404);
    }

    await client.query(
      `
        UPDATE zonal_offices
        SET name = $1,
            address = $2,
            city = $3,
            state = $4,
            phone = $5,
            email = $6,
            is_active = $7,
            ${geoJson ? 'jurisdiction_polygon = ST_SetSRID(ST_GeomFromGeoJSON($8), 4326)::geography,' : ''}
            updated_at = NOW()
        WHERE id = $${geoJson ? 9 : 8}
      `,
      geoJson
        ? [
            input.name?.trim() ?? existing.name,
            input.address?.trim() ?? existing.address,
            input.city?.trim() ?? existing.city,
            input.state?.trim() ?? existing.state,
            input.phone === undefined ? existing.phone : input.phone,
            input.email === undefined ? existing.email : input.email?.toLowerCase() ?? null,
            input.isActive ?? existing.is_active,
            geoJson,
            zoneId,
          ]
        : [
            input.name?.trim() ?? existing.name,
            input.address?.trim() ?? existing.address,
            input.city?.trim() ?? existing.city,
            input.state?.trim() ?? existing.state,
            input.phone === undefined ? existing.phone : input.phone,
            input.email === undefined ? existing.email : input.email?.toLowerCase() ?? null,
            input.isActive ?? existing.is_active,
            zoneId,
          ]
    );

    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action:
        input.isActive !== undefined && input.isActive !== existing.is_active
          ? input.isActive
            ? 'zonal_office.activated'
            : 'zonal_office.deactivated'
          : 'zonal_office.updated',
      entityType: 'zonal_office',
      entityId: zoneId,
      oldData: { name: existing.name, isActive: existing.is_active },
      newData: {
        name: input.name?.trim() ?? existing.name,
        isActive: input.isActive ?? existing.is_active,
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

  return getZonalOfficeDetail(zoneId);
}

export async function listPlatformUsers(filters: {
  role?: string;
  isActive?: boolean;
  search?: string;
  page: number;
  limit: number;
}) {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.role) {
    params.push(filters.role);
    conditions.push(`u.role = $${params.length}`);
  }
  if (filters.isActive !== undefined) {
    params.push(filters.isActive);
    conditions.push(`u.is_active = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    conditions.push(`(u.name ILIKE $${params.length} OR COALESCE(u.email, '') ILIKE $${params.length})`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const unionSql = `
    SELECT id, name::text AS name, email::text AS email, 'super_admin'::text AS role, NULL::uuid AS zonal_office_id, NULL::text AS zonal_office_name, is_active, created_at FROM super_admins
    UNION ALL
    SELECT ou.id, ou.name::text, ou.email::text, ou.role::text, ou.zonal_office_id, zo.name::text, ou.is_active, ou.created_at FROM office_users ou LEFT JOIN zonal_offices zo ON zo.id = ou.zonal_office_id
    UNION ALL
    SELECT d.id, d.name::text, COALESCE(d.email, d.phone)::text, 'driver'::text, d.zonal_office_id, zo.name::text, d.is_active, d.created_at FROM drivers d LEFT JOIN zonal_offices zo ON zo.id = d.zonal_office_id
    UNION ALL
    SELECT id, name::text, email::text, 'citizen'::text, NULL::uuid, NULL::text, is_active, created_at FROM citizens
  `;

  const offset = (filters.page - 1) * filters.limit;
  const [countRes, listRes] = await Promise.all([
    query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM (${unionSql}) u ${whereSql}`,
      params
    ),
    query<{
      id: string;
      name: string;
      email: string;
      role: string;
      zonal_office_id: string | null;
      zonal_office_name: string | null;
      is_active: boolean;
      created_at: Date;
    }>(
      `SELECT * FROM (${unionSql}) u ${whereSql} ORDER BY u.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, filters.limit, offset]
    ),
  ]);

  return {
    total: Number(countRes.rows[0]?.total ?? 0),
    users: listRes.rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      zonalOfficeId: u.zonal_office_id,
      zonalOfficeName: u.zonal_office_name,
      isActive: u.is_active,
      createdAt: u.created_at,
    })),
  };
}

export async function getPlatformUserDetail(role: string, userId: string) {
  let sql = '';
  if (role === 'super_admin') {
    sql = `SELECT id, name, email, 'super_admin'::text AS role, NULL::uuid AS zonal_office_id, NULL::text AS zonal_office_name, NULL::text AS phone, is_active, created_at, updated_at FROM super_admins WHERE id = $1`;
  } else if (['manager', 'operator', 'verifier'].includes(role)) {
    sql = `SELECT ou.id, ou.name, ou.email, ou.role::text AS role, ou.zonal_office_id, zo.name AS zonal_office_name, NULL::text AS phone, ou.is_active, ou.created_at, ou.updated_at FROM office_users ou LEFT JOIN zonal_offices zo ON zo.id = ou.zonal_office_id WHERE ou.id = $1`;
  } else if (role === 'driver') {
    sql = `SELECT d.id, d.name, COALESCE(d.email, '') AS email, 'driver'::text AS role, d.zonal_office_id, zo.name AS zonal_office_name, d.phone, d.is_active, d.created_at, d.updated_at FROM drivers d LEFT JOIN zonal_offices zo ON zo.id = d.zonal_office_id WHERE d.id = $1`;
  } else if (role === 'citizen') {
    sql = `SELECT id, name, email, 'citizen'::text AS role, NULL::uuid AS zonal_office_id, NULL::text AS zonal_office_name, phone, is_active, created_at, updated_at FROM citizens WHERE id = $1`;
  } else {
    throw new AppError('Invalid user role', 400);
  }

  const res = await query<{
    id: string;
    name: string;
    email: string;
    role: string;
    zonal_office_id: string | null;
    zonal_office_name: string | null;
    phone: string | null;
    is_active: boolean;
    created_at: Date;
    updated_at: Date;
  }>(sql, [userId]);

  const u = res.rows[0];
  if (!u) return null;

  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    zonalOfficeId: u.zonal_office_id,
    zonalOfficeName: u.zonal_office_name,
    phone: u.phone,
    isActive: u.is_active,
    createdAt: u.created_at,
    updatedAt: u.updated_at,
  };
}

export async function setPlatformUserStatus(
  adminId: string,
  role: string,
  userId: string,
  isActive: boolean,
  reason?: string,
  ipAddress?: string
) {
  const tableMap: Record<string, string> = {
    super_admin: 'super_admins',
    manager: 'office_users',
    operator: 'office_users',
    verifier: 'office_users',
    driver: 'drivers',
    citizen: 'citizens',
  };
  const table = tableMap[role];
  if (!table) {
    throw new AppError('Invalid user role', 400);
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    if (role === 'super_admin' && !isActive) {
      if (userId === adminId) {
        throw new AppError('You cannot deactivate your own Super Admin account', 403);
      }
      const activeAdmins = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM super_admins WHERE is_active = true FOR UPDATE`
      );
      if (Number(activeAdmins.rows[0]?.count ?? 0) <= 1) {
        throw new AppError('Cannot deactivate the final active Super Admin account', 403);
      }
    }

    const existingRes = await client.query<{ id: string; is_active: boolean }>(
      `SELECT id, is_active FROM ${table} WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('User account not found', 404);
    }

    await client.query(
      `UPDATE ${table} SET is_active = $1, updated_at = NOW() WHERE id = $2`,
      [isActive, userId]
    );

    if (role === 'driver' && !isActive) {
      await client.query(
        `UPDATE location_sessions SET is_active = false, ended_at = COALESCE(ended_at, NOW()) WHERE driver_id = $1 AND is_active = true`,
        [userId]
      );
      await client.query(
        `UPDATE collector_unit_driver_history SET unassigned_at = NOW(), unassignment_reason = $2 WHERE driver_id = $1 AND unassigned_at IS NULL`,
        [userId, reason?.trim() || 'Deactivated by Super Admin']
      );
      await client.query(
        `UPDATE collector_units SET current_driver_id = NULL, is_available = false, duty_status = 'off_duty', updated_at = NOW() WHERE current_driver_id = $1`,
        [userId]
      );
    }

    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action: isActive ? 'user.activated' : 'user.deactivated',
      entityType: role,
      entityId: userId,
      oldData: { isActive: existing.is_active },
      newData: { isActive, reason: reason?.trim() || null },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return getPlatformUserDetail(role, userId);
}

/**
 * Permanently erases a user account and its credentials from PostgreSQL.
 */
export async function deletePlatformUser(
  adminId: string,
  role: string,
  userId: string,
  reason?: string,
  ipAddress?: string
): Promise<{ id: string; role: string; deleted: true }> {
  const tableMap: Record<string, string> = {
    super_admin: 'super_admins',
    manager: 'office_users',
    operator: 'office_users',
    verifier: 'office_users',
    driver: 'drivers',
    citizen: 'citizens',
  };
  const table = tableMap[role];
  if (!table) {
    throw new AppError('Invalid user role', 400);
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    if (role === 'super_admin') {
      if (userId === adminId) {
        throw new AppError('You cannot delete your own Super Admin account', 403);
      }
      const activeAdmins = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM super_admins WHERE is_active = true FOR UPDATE`
      );
      if (Number(activeAdmins.rows[0]?.count ?? 0) <= 1) {
        throw new AppError('Cannot delete the final active Super Admin account', 403);
      }
    }

    const existingRes = await client.query<{ id: string; email: string | null }>(
      `SELECT id, email FROM ${table} WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('User account not found', 404);
    }

    if (role === 'driver') {
      await hardDeleteDriver(client, userId);
    } else if (role === 'citizen') {
      await client.query(
        `DELETE FROM collection_tasks WHERE complaint_id IN (SELECT id FROM complaints WHERE citizen_id = $1)`,
        [userId]
      );
      await client.query(`DELETE FROM complaints WHERE citizen_id = $1`, [userId]);
      await client.query(
        `DELETE FROM notifications WHERE recipient_type = 'citizen' AND recipient_id = $1`,
        [userId]
      );
      await client.query(`DELETE FROM citizens WHERE id = $1`, [userId]);
    } else if (role === 'super_admin') {
      await client.query(
        `UPDATE zonal_offices SET created_by = $2 WHERE created_by = $1`,
        [userId, adminId]
      );
      await client.query(
        `DELETE FROM notifications WHERE recipient_type = 'super_admin' AND recipient_id = $1`,
        [userId]
      );
      await client.query(`DELETE FROM super_admins WHERE id = $1`, [userId]);
    } else {
      await client.query(
        `DELETE FROM notifications WHERE recipient_type = 'office_user' AND recipient_id = $1`,
        [userId]
      );
      await client.query(`DELETE FROM office_users WHERE id = $1`, [userId]);
    }

    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action: 'user.deleted',
      entityType: role,
      entityId: userId,
      oldData: { email: existing.email },
      newData: { deleted: true, reason: reason?.trim() || 'Removed by Super Admin' },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
    return { id: userId, role, deleted: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function createSuperAdminAccount(
  adminId: string,
  input: { name: string; email: string; password: string },
  ipAddress?: string
) {
  const client = await getClient();
  let newId = '';

  try {
    await client.query('BEGIN');
    const pwHash = await hashPassword(input.password);
    const res = await client.query<{ id: string }>(
      `
        INSERT INTO super_admins (name, email, password_hash, is_active)
        VALUES ($1, $2, $3, true)
        RETURNING id
      `,
      [input.name.trim(), input.email.trim().toLowerCase(), pwHash]
    );
    newId = res.rows[0].id;

    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action: 'super_admin.created',
      entityType: 'super_admin',
      entityId: newId,
      newData: { name: input.name.trim(), email: input.email.trim().toLowerCase() },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return getPlatformUserDetail('super_admin', newId);
}

export async function createOfficeStaffAccount(
  adminId: string,
  input: {
    zonalOfficeId: string;
    name: string;
    email: string;
    password: string;
    role: OfficeUserRole;
  },
  ipAddress?: string
) {
  const client = await getClient();
  let newId = '';

  try {
    await client.query('BEGIN');

    const zoneCheck = await client.query<{ id: string }>(
      `SELECT id FROM zonal_offices WHERE id = $1`,
      [input.zonalOfficeId]
    );
    if (!zoneCheck.rows[0]) {
      throw new AppError('Zonal Office not found', 404);
    }

    const pwHash = await hashPassword(input.password);
    const res = await client.query<{ id: string }>(
      `
        INSERT INTO office_users (zonal_office_id, name, email, password_hash, role, is_active)
        VALUES ($1, $2, $3, $4, $5::office_user_role, true)
        RETURNING id
      `,
      [
        input.zonalOfficeId,
        input.name.trim(),
        input.email.trim().toLowerCase(),
        pwHash,
        input.role,
      ]
    );
    newId = res.rows[0].id;

    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action: 'office_user.created',
      entityType: 'office_user',
      entityId: newId,
      newData: {
        zonalOfficeId: input.zonalOfficeId,
        role: input.role,
        email: input.email.trim().toLowerCase(),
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

  return getPlatformUserDetail(input.role, newId);
}

export async function updateOfficeStaffRole(
  adminId: string,
  userId: string,
  newRole: OfficeUserRole,
  reason: string,
  ipAddress?: string
) {
  const client = await getClient();
  try {
    await client.query('BEGIN');
    const existingRes = await client.query<{ id: string; role: string }>(
      `SELECT id, role::text AS role FROM office_users WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('Office staff user not found', 404);
    }

    await client.query(
      `UPDATE office_users SET role = $1::office_user_role, updated_at = NOW() WHERE id = $2`,
      [newRole, userId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action: 'office_user.role_changed',
      entityType: 'office_user',
      entityId: userId,
      oldData: { role: existing.role },
      newData: { role: newRole, reason: reason.trim() },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return getPlatformUserDetail(newRole, userId);
}

export async function listAllPlatformComplaints(filters: {
  status?: string;
  wasteCategory?: string;
  zonalOfficeId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page: number;
  limit: number;
}) {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`c.status = $${params.length}::complaint_status_enum`);
  }
  if (filters.wasteCategory) {
    params.push(filters.wasteCategory);
    conditions.push(`c.waste_category = $${params.length}::waste_category_enum`);
  }
  if (filters.zonalOfficeId) {
    params.push(filters.zonalOfficeId);
    conditions.push(`c.zonal_office_id = $${params.length}`);
  }
  if (filters.dateFrom) {
    params.push(filters.dateFrom);
    conditions.push(`c.created_at >= $${params.length}::timestamptz`);
  }
  if (filters.dateTo) {
    params.push(filters.dateTo);
    conditions.push(`c.created_at <= $${params.length}::timestamptz`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    conditions.push(
      `(c.complaint_number ILIKE $${params.length} OR COALESCE(c.address, '') ILIKE $${params.length})`
    );
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (filters.page - 1) * filters.limit;

  const [countRes, listRes] = await Promise.all([
    query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM complaints c ${whereSql}`, params),
    query<{
      id: string;
      complaint_number: string;
      status: string;
      priority: string;
      waste_category: string;
      address: string | null;
      zonal_office_name: string | null;
      zonal_office_code: string | null;
      collection_area_name: string | null;
      citizen_name: string;
      unit_code: string | null;
      created_at: Date;
    }>(
      `
        SELECT
          c.id, c.complaint_number, c.status::text AS status, c.priority::text AS priority,
          c.waste_category::text AS waste_category, c.address,
          zo.name AS zonal_office_name, zo.code AS zonal_office_code,
          ca.name AS collection_area_name, cit.name AS citizen_name,
          cu.unit_code, c.created_at
        FROM complaints c
        JOIN citizens cit ON cit.id = c.citizen_id
        LEFT JOIN zonal_offices zo ON zo.id = c.zonal_office_id
        LEFT JOIN collection_areas ca ON ca.id = c.collection_area_id
        LEFT JOIN LATERAL (
          SELECT collector_unit_id FROM collection_tasks ct
          WHERE ct.complaint_id = c.id AND ct.status <> 'cancelled'
          ORDER BY ct.created_at DESC LIMIT 1
        ) lt ON true
        LEFT JOIN collector_units cu ON cu.id = lt.collector_unit_id
        ${whereSql}
        ORDER BY c.created_at DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      [...params, filters.limit, offset]
    ),
  ]);

  return {
    total: Number(countRes.rows[0]?.total ?? 0),
    complaints: listRes.rows.map((r) => ({
      id: r.id,
      complaintNumber: r.complaint_number,
      status: r.status,
      priority: r.priority,
      wasteCategory: r.waste_category,
      address: r.address,
      zonalOfficeName: r.zonal_office_name,
      zonalOfficeCode: r.zonal_office_code,
      collectionAreaName: r.collection_area_name,
      citizenName: r.citizen_name,
      unitCode: r.unit_code,
      createdAt: r.created_at,
    })),
  };
}

export async function getAdminComplaintDetail(complaintId: string) {
  const [compRes, photosRes, verRes] = await Promise.all([
    query<{
      id: string;
      complaint_number: string;
      status: string;
      priority: string;
      waste_category: string;
      address: string | null;
      description: string | null;
      latitude: number;
      longitude: number;
      zonal_office_name: string | null;
      collection_area_name: string | null;
      citizen_name: string;
      created_at: Date;
      resolved_at: Date | null;
    }>(
      `
        SELECT
          c.id, c.complaint_number, c.status::text AS status, c.priority::text AS priority,
          c.waste_category::text AS waste_category, c.address, c.description,
          ST_Y(c.location::geometry) AS latitude, ST_X(c.location::geometry) AS longitude,
          zo.name AS zonal_office_name, ca.name AS collection_area_name,
          cit.name AS citizen_name, c.created_at, c.resolved_at
        FROM complaints c
        JOIN citizens cit ON cit.id = c.citizen_id
        LEFT JOIN zonal_offices zo ON zo.id = c.zonal_office_id
        LEFT JOIN collection_areas ca ON ca.id = c.collection_area_id
        WHERE c.id = $1
      `,
      [complaintId]
    ),
    query<{ photo_url: string; photo_type: string }>(
      `SELECT photo_url, photo_type::text AS photo_type FROM complaint_photos WHERE complaint_id = $1 ORDER BY uploaded_at ASC`,
      [complaintId]
    ),
    query<{
      decision: string;
      dispute_reason: string | null;
      officer_decision: string | null;
      officer_notes: string | null;
      decided_at: Date | null;
    }>(
      `SELECT decision::text AS decision, dispute_reason, officer_decision::text AS officer_decision, officer_notes, decided_at FROM completion_verifications WHERE complaint_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [complaintId]
    ),
  ]);

  const c = compRes.rows[0];
  if (!c) return null;

  const mapAdminPhoto = (type: string) =>
    photosRes.rows
      .filter((p) => p.photo_type === type)
      .map((p) => `/api/v1/admin/complaints/${c.id}/photos/${path.basename(p.photo_url)}`);

  return {
    id: c.id,
    complaintNumber: c.complaint_number,
    status: c.status,
    priority: c.priority,
    wasteCategory: c.waste_category,
    address: c.address,
    description: c.description,
    latitude: Number(c.latitude),
    longitude: Number(c.longitude),
    zonalOfficeName: c.zonal_office_name,
    collectionAreaName: c.collection_area_name,
    citizenName: c.citizen_name,
    createdAt: c.created_at,
    resolvedAt: c.resolved_at,
    originalPhotos: mapAdminPhoto('original'),
    completionPhotos: mapAdminPhoto('completion'),
    disputePhotos: mapAdminPhoto('dispute'),
    verification: verRes.rows[0]
      ? {
          decision: verRes.rows[0].decision,
          disputeReason: verRes.rows[0].dispute_reason,
          officerDecision: verRes.rows[0].officer_decision,
          officerNotes: verRes.rows[0].officer_notes,
          decidedAt: verRes.rows[0].decided_at,
        }
      : null,
  };
}

export async function getAdminComplaintPhotoPath(
  complaintId: string,
  filename: string
): Promise<string | null> {
  const photoUrl = `/uploads/complaints/${filename}`;
  const res = await query<{ photo_url: string }>(
    `SELECT photo_url FROM complaint_photos WHERE complaint_id = $1 AND photo_url = $2 LIMIT 1`,
    [complaintId, photoUrl]
  );
  return res.rows[0]?.photo_url ?? null;
}

export async function interveneComplaint(
  adminId: string,
  complaintId: string,
  action: 'escalate_urgent' | 'escalate' | 'force_close' | 'close' | 'reopen' | 'flag_review',
  reason: string,
  ipAddress?: string
) {
  const normalizedAction =
    action === 'escalate'
      ? 'escalate_urgent'
      : action === 'close'
        ? 'force_close'
        : action;
  const trimmedReason = reason.trim();

  const client = await getClient();
  try {
    await client.query('BEGIN');
    const existingRes = await client.query<{ id: string; priority: string; status: string }>(
      `SELECT id, priority::text AS priority, status::text AS status FROM complaints WHERE id = $1 FOR UPDATE`,
      [complaintId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('Complaint not found', 404);
    }

    if (normalizedAction === 'escalate_urgent') {
      await client.query(
        `UPDATE complaints SET priority = 'urgent', updated_at = NOW() WHERE id = $1`,
        [complaintId]
      );
    } else if (normalizedAction === 'force_close') {
      await client.query(
        `UPDATE complaints SET status = 'closed', resolved_at = COALESCE(resolved_at, NOW()), updated_at = NOW() WHERE id = $1`,
        [complaintId]
      );
      await client.query(
        `
          UPDATE collection_tasks
          SET status = 'cancelled',
              cancelled_at = COALESCE(cancelled_at, NOW()),
              cancellation_reason = $2,
              updated_at = NOW()
          WHERE complaint_id = $1
            AND status IN ('pending', 'assigned', 'en_route', 'arrived', 'in_progress')
        `,
        [complaintId, trimmedReason]
      );
      await client.query(
        `
          UPDATE task_assignments
          SET unassigned_at = NOW(),
              unassignment_reason = $2
          WHERE task_id IN (SELECT id FROM collection_tasks WHERE complaint_id = $1)
            AND unassigned_at IS NULL
        `,
        [complaintId, trimmedReason]
      );
    } else if (normalizedAction === 'reopen') {
      await client.query(
        `UPDATE complaints SET status = 'reopened', resolved_at = NULL, updated_at = NOW() WHERE id = $1`,
        [complaintId]
      );
    }

    await recordAuditLog(client, {
      actorType: ActorType.SUPER_ADMIN,
      actorId: adminId,
      action: `complaint.admin_${normalizedAction}`,
      entityType: 'complaint',
      entityId: complaintId,
      oldData: { priority: existing.priority, status: existing.status },
      newData: { action: normalizedAction, reason: trimmedReason },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  if (normalizedAction === 'reopen') {
    try {
      await tryAllocateComplaint(complaintId);
    } catch {
      // Non-blocking: complaint remains reopened for manual or next-duty dispatch
    }
  }

  return getAdminComplaintDetail(complaintId);
}

export async function listAllCollectorUnits() {
  const res = await query<{
    id: string;
    unit_code: string;
    name: string;
    duty_status: string;
    is_available: boolean;
    is_active: boolean;
    zonal_office_name: string;
    zonal_office_code: string;
    driver_name: string | null;
    vehicle_reg: string | null;
    vehicle_type: string | null;
    completed_tasks: string;
    pending_tasks: string;
  }>(`
    SELECT
      cu.id, cu.unit_code, cu.name, cu.duty_status::text AS duty_status,
      cu.is_available, cu.is_active,
      zo.name AS zonal_office_name, zo.code AS zonal_office_code,
      d.name AS driver_name,
      v.registration_number AS vehicle_reg,
      v.vehicle_type::text AS vehicle_type,
      (SELECT COUNT(*) FROM collection_tasks ct WHERE ct.collector_unit_id = cu.id AND ct.status = 'completed')::text AS completed_tasks,
      (SELECT COUNT(*) FROM collection_tasks ct WHERE ct.collector_unit_id = cu.id AND ct.status IN ('pending', 'assigned', 'en_route', 'arrived', 'in_progress'))::text AS pending_tasks
    FROM collector_units cu
    JOIN zonal_offices zo ON zo.id = cu.zonal_office_id
    LEFT JOIN drivers d ON d.id = cu.current_driver_id
    LEFT JOIN vehicles v ON v.id = cu.current_vehicle_id
    ORDER BY cu.is_active DESC, zo.code ASC, cu.unit_code ASC
  `);

  return res.rows.map((r) => ({
    id: r.id,
    unitCode: r.unit_code,
    name: r.name,
    dutyStatus: r.duty_status,
    isAvailable: r.is_available,
    isActive: r.is_active,
    zonalOfficeName: r.zonal_office_name,
    zonalOfficeCode: r.zonal_office_code,
    driverName: r.driver_name,
    vehicleReg: r.vehicle_reg,
    vehicleType: r.vehicle_type,
    completedTasks: Number(r.completed_tasks),
    pendingTasks: Number(r.pending_tasks),
  }));
}

export async function listAllVehicles() {
  const res = await query<{
    id: string;
    registration_number: string;
    vehicle_type: string;
    capacity_kg: string | null;
    is_available: boolean;
    is_active: boolean;
    zonal_office_name: string;
    zonal_office_code: string;
    unit_code: string | null;
    unit_name: string | null;
    created_at: Date;
  }>(`
    SELECT
      v.id, v.registration_number, v.vehicle_type::text AS vehicle_type,
      v.capacity_kg, v.is_available, v.is_active,
      zo.name AS zonal_office_name, zo.code AS zonal_office_code,
      cu.unit_code, cu.name AS unit_name, v.created_at
    FROM vehicles v
    JOIN zonal_offices zo ON zo.id = v.zonal_office_id
    LEFT JOIN collector_units cu ON cu.current_vehicle_id = v.id AND cu.is_active = true
    ORDER BY v.is_active DESC, zo.code ASC, v.registration_number ASC
  `);

  return res.rows.map((r) => ({
    id: r.id,
    registrationNumber: r.registration_number,
    vehicleType: r.vehicle_type,
    capacityKg: r.capacity_kg !== null ? Number(r.capacity_kg) : null,
    isAvailable: r.is_available,
    isActive: r.is_active,
    zonalOfficeName: r.zonal_office_name,
    zonalOfficeCode: r.zonal_office_code,
    assignedUnitCode: r.unit_code,
    assignedUnitName: r.unit_name,
    createdAt: r.created_at,
  }));
}

export async function listAuditLogs(filters: {
  actorType?: string;
  entityType?: string;
  action?: string;
  dateFrom?: string;
  dateTo?: string;
  page: number;
  limit: number;
}) {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.actorType) {
    params.push(filters.actorType);
    conditions.push(`actor_type = $${params.length}::actor_type_enum`);
  }
  if (filters.entityType) {
    params.push(filters.entityType);
    conditions.push(`entity_type = $${params.length}`);
  }
  if (filters.action) {
    params.push(`%${filters.action}%`);
    conditions.push(`action ILIKE $${params.length}`);
  }
  if (filters.dateFrom) {
    params.push(filters.dateFrom);
    conditions.push(`created_at >= $${params.length}::timestamptz`);
  }
  if (filters.dateTo) {
    params.push(filters.dateTo);
    conditions.push(`created_at <= $${params.length}::timestamptz`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (filters.page - 1) * filters.limit;

  const [countRes, listRes] = await Promise.all([
    query<{ total: string }>(`SELECT COUNT(*)::text AS total FROM audit_logs ${whereSql}`, params),
    query<{
      id: string;
      actor_type: string;
      actor_id: string | null;
      action: string;
      entity_type: string;
      entity_id: string | null;
      old_data: Record<string, unknown> | null;
      new_data: Record<string, unknown> | null;
      created_at: Date;
    }>(
      `
        SELECT id, actor_type::text AS actor_type, actor_id, action, entity_type, entity_id, old_data, new_data, created_at
        FROM audit_logs
        ${whereSql}
        ORDER BY created_at DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      [...params, filters.limit, offset]
    ),
  ]);

  return {
    total: Number(countRes.rows[0]?.total ?? 0),
    logs: listRes.rows.map((l) => ({
      id: l.id,
      actorType: l.actor_type,
      actorId: l.actor_id,
      action: l.action,
      entityType: l.entity_type,
      entityId: l.entity_id,
      oldData: l.old_data,
      newData: l.new_data,
      createdAt: l.created_at,
    })),
  };
}
