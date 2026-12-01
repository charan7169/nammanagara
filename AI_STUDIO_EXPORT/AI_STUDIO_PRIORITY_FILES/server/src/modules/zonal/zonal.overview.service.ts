import path from 'path';
import { getClient, query } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { ActorType } from '../../types';
import { recordAuditLog } from '../../utils/audit';
import { tryAllocateComplaint } from '../allocation/allocation.service';

export interface ZonalOverviewStats {
  totalComplaints: number;
  pendingComplaints: number;
  inProgressComplaints: number;
  completedComplaints: number;
  disputedComplaints: number;
  unallocatedComplaints: number;
  activeCollectorUnits: number;
  availableCollectorUnits: number;
  onDutyCollectorUnits: number;
  overdueTasks: number;
}

export interface ZonalComplaintSummary {
  id: string;
  complaintNumber: string;
  citizenName: string;
  citizenEmail: string;
  latitude: number;
  longitude: number;
  address: string | null;
  landmark: string | null;
  collectionAreaId: string | null;
  collectionAreaName: string | null;
  zonalOfficeId: string | null;
  wasteCategory: string;
  description: string | null;
  priority: string;
  status: string;
  requiresGeographicAllocation: boolean;
  photos: string[];
  assignedUnitId: string | null;
  assignedUnitCode: string | null;
  assignedUnitName: string | null;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
}

export interface ZonalComplaintFilters {
  status?: string;
  wasteCategory?: string;
  priority?: string;
  unallocatedOnly?: boolean;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  page: number;
  limit: number;
}

function mapComplaintPhotoPaths(complaintId: string, urls: string[] | null): string[] {
  return (urls ?? []).map(
    (photoUrl) => `/api/v1/zonal/complaints/${complaintId}/photos/${path.basename(photoUrl)}`
  );
}

export async function getZonalOverview(zonalOfficeId: string): Promise<ZonalOverviewStats> {
  const [complaintCounts, unitCounts, overdueCounts] = await Promise.all([
    query<{
      total: string;
      pending: string;
      in_progress: string;
      completed: string;
      disputed: string;
      unallocated: string;
    }>(
      `
        SELECT
          COUNT(*) FILTER (WHERE zonal_office_id = $1)::text AS total,
          COUNT(*) FILTER (
            WHERE zonal_office_id = $1 AND status IN ('submitted', 'assigned', 'reopened')
          )::text AS pending,
          COUNT(*) FILTER (
            WHERE zonal_office_id = $1 AND status IN ('driver_en_route', 'collecting', 'awaiting_verification')
          )::text AS in_progress,
          COUNT(*) FILTER (
            WHERE zonal_office_id = $1 AND status IN ('completed', 'verified', 'closed')
          )::text AS completed,
          COUNT(*) FILTER (
            WHERE zonal_office_id = $1 AND status = 'disputed'
          )::text AS disputed,
          COUNT(*) FILTER (
            WHERE (zonal_office_id = $1 AND collection_area_id IS NULL)
               OR (zonal_office_id IS NULL AND collection_area_id IS NULL)
          )::text AS unallocated
        FROM complaints
      `,
      [zonalOfficeId]
    ),
    query<{
      active_units: string;
      available_units: string;
      on_duty_units: string;
    }>(
      `
        SELECT
          COUNT(*) FILTER (WHERE is_active = true)::text AS active_units,
          COUNT(*) FILTER (WHERE is_active = true AND is_available = true)::text AS available_units,
          COUNT(*) FILTER (WHERE is_active = true AND duty_status <> 'off_duty')::text AS on_duty_units
        FROM collector_units
        WHERE zonal_office_id = $1
      `,
      [zonalOfficeId]
    ),
    query<{ overdue: string }>(
      `
        SELECT COUNT(*)::text AS overdue
        FROM collection_tasks ct
        JOIN task_sla ts ON ts.task_id = ct.id
        WHERE ct.zonal_office_id = $1
          AND ct.status IN ('pending', 'assigned', 'en_route', 'arrived', 'in_progress')
          AND (
            ts.is_escalated = true
            OR (ts.completion_deadline IS NOT NULL AND ts.completion_deadline < NOW())
          )
      `,
      [zonalOfficeId]
    ),
  ]);

  const c = complaintCounts.rows[0];
  const u = unitCounts.rows[0];
  const o = overdueCounts.rows[0];

  return {
    totalComplaints: Number(c?.total ?? 0),
    pendingComplaints: Number(c?.pending ?? 0),
    inProgressComplaints: Number(c?.in_progress ?? 0),
    completedComplaints: Number(c?.completed ?? 0),
    disputedComplaints: Number(c?.disputed ?? 0),
    unallocatedComplaints: Number(c?.unallocated ?? 0),
    activeCollectorUnits: Number(u?.active_units ?? 0),
    availableCollectorUnits: Number(u?.available_units ?? 0),
    onDutyCollectorUnits: Number(u?.on_duty_units ?? 0),
    overdueTasks: Number(o?.overdue ?? 0),
  };
}

export async function listZonalComplaints(
  zonalOfficeId: string,
  filters: ZonalComplaintFilters
): Promise<{ complaints: ZonalComplaintSummary[]; total: number }> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.unallocatedOnly) {
    params.push(zonalOfficeId);
    conditions.push(`((c.zonal_office_id = $1 AND c.collection_area_id IS NULL) OR (c.zonal_office_id IS NULL AND c.collection_area_id IS NULL))`);
  } else {
    params.push(zonalOfficeId);
    conditions.push(`(c.zonal_office_id = $1 OR (c.zonal_office_id IS NULL AND c.collection_area_id IS NULL))`);
  }

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`c.status = $${params.length}::complaint_status_enum`);
  }

  if (filters.wasteCategory) {
    params.push(filters.wasteCategory);
    conditions.push(`c.waste_category = $${params.length}::waste_category_enum`);
  }

  if (filters.priority) {
    params.push(filters.priority);
    conditions.push(`c.priority = $${params.length}::priority_enum`);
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
      `(c.complaint_number ILIKE $${params.length} OR COALESCE(c.address, '') ILIKE $${params.length} OR COALESCE(c.description, '') ILIKE $${params.length})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const offset = (filters.page - 1) * filters.limit;

  const countSql = `
    SELECT COUNT(*)::text AS total
    FROM complaints c
    ${whereClause}
  `;

  const listParams = [...params, filters.limit, offset];
  const listSql = `
    SELECT
      c.id,
      c.complaint_number,
      cit.name AS citizen_name,
      cit.email AS citizen_email,
      ST_Y(c.location::geometry) AS latitude,
      ST_X(c.location::geometry) AS longitude,
      c.address,
      c.landmark,
      c.collection_area_id,
      ca.name AS collection_area_name,
      c.zonal_office_id,
      c.waste_category::text AS waste_category,
      c.description,
      c.priority::text AS priority,
      c.status::text AS status,
      c.created_at,
      c.updated_at,
      c.resolved_at,
      cu.id AS assigned_unit_id,
      cu.unit_code AS assigned_unit_code,
      cu.name AS assigned_unit_name,
      COALESCE(
        array_agg(cp.photo_url ORDER BY cp.uploaded_at) FILTER (WHERE cp.id IS NOT NULL),
        ARRAY[]::text[]
      ) AS photo_urls
    FROM complaints c
    JOIN citizens cit ON cit.id = c.citizen_id
    LEFT JOIN collection_areas ca ON ca.id = c.collection_area_id
    LEFT JOIN complaint_photos cp ON cp.complaint_id = c.id
    LEFT JOIN LATERAL (
      SELECT ct.collector_unit_id
      FROM collection_tasks ct
      WHERE ct.complaint_id = c.id AND ct.status <> 'cancelled'
      ORDER BY ct.created_at DESC
      LIMIT 1
    ) latest_task ON true
    LEFT JOIN collector_units cu ON cu.id = latest_task.collector_unit_id
    ${whereClause}
    GROUP BY c.id, cit.name, cit.email, ca.name, cu.id, cu.unit_code, cu.name
    ORDER BY
      CASE WHEN c.collection_area_id IS NULL THEN 0 ELSE 1 END ASC,
      c.created_at DESC
    LIMIT $${listParams.length - 1} OFFSET $${listParams.length}
  `;

  const [countRes, listRes] = await Promise.all([
    query<{ total: string }>(countSql, params),
    query<{
      id: string;
      complaint_number: string;
      citizen_name: string;
      citizen_email: string;
      latitude: number;
      longitude: number;
      address: string | null;
      landmark: string | null;
      collection_area_id: string | null;
      collection_area_name: string | null;
      zonal_office_id: string | null;
      waste_category: string;
      description: string | null;
      priority: string;
      status: string;
      created_at: Date;
      updated_at: Date;
      resolved_at: Date | null;
      assigned_unit_id: string | null;
      assigned_unit_code: string | null;
      assigned_unit_name: string | null;
      photo_urls: string[];
    }>(listSql, listParams),
  ]);

  return {
    total: Number(countRes.rows[0]?.total ?? 0),
    complaints: listRes.rows.map((row) => ({
      id: row.id,
      complaintNumber: row.complaint_number,
      citizenName: row.citizen_name,
      citizenEmail: row.citizen_email,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      address: row.address,
      landmark: row.landmark,
      collectionAreaId: row.collection_area_id,
      collectionAreaName: row.collection_area_name,
      zonalOfficeId: row.zonal_office_id,
      wasteCategory: row.waste_category,
      description: row.description,
      priority: row.priority,
      status: row.status,
      requiresGeographicAllocation: row.collection_area_id === null,
      photos: mapComplaintPhotoPaths(row.id, row.photo_urls),
      assignedUnitId: row.assigned_unit_id,
      assignedUnitCode: row.assigned_unit_code,
      assignedUnitName: row.assigned_unit_name,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      resolvedAt: row.resolved_at,
    })),
  };
}

export async function getZonalComplaintDetail(
  zonalOfficeId: string,
  complaintId: string
): Promise<ZonalComplaintSummary | null> {
  const res = await query<{
    id: string;
    complaint_number: string;
    citizen_name: string;
    citizen_email: string;
    latitude: number;
    longitude: number;
    address: string | null;
    landmark: string | null;
    collection_area_id: string | null;
    collection_area_name: string | null;
    zonal_office_id: string | null;
    waste_category: string;
    description: string | null;
    priority: string;
    status: string;
    created_at: Date;
    updated_at: Date;
    resolved_at: Date | null;
    assigned_unit_id: string | null;
    assigned_unit_code: string | null;
    assigned_unit_name: string | null;
    photo_urls: string[];
  }>(
    `
      SELECT
        c.id,
        c.complaint_number,
        cit.name AS citizen_name,
        cit.email AS citizen_email,
        ST_Y(c.location::geometry) AS latitude,
        ST_X(c.location::geometry) AS longitude,
        c.address,
        c.landmark,
        c.collection_area_id,
        ca.name AS collection_area_name,
        c.zonal_office_id,
        c.waste_category::text AS waste_category,
        c.description,
        c.priority::text AS priority,
        c.status::text AS status,
        c.created_at,
        c.updated_at,
        c.resolved_at,
        cu.id AS assigned_unit_id,
        cu.unit_code AS assigned_unit_code,
        cu.name AS assigned_unit_name,
        COALESCE(
          array_agg(cp.photo_url ORDER BY cp.uploaded_at) FILTER (WHERE cp.id IS NOT NULL),
          ARRAY[]::text[]
        ) AS photo_urls
      FROM complaints c
      JOIN citizens cit ON cit.id = c.citizen_id
      LEFT JOIN collection_areas ca ON ca.id = c.collection_area_id
      LEFT JOIN complaint_photos cp ON cp.complaint_id = c.id
      LEFT JOIN LATERAL (
        SELECT ct.collector_unit_id
        FROM collection_tasks ct
        WHERE ct.complaint_id = c.id AND ct.status <> 'cancelled'
        ORDER BY ct.created_at DESC
        LIMIT 1
      ) latest_task ON true
      LEFT JOIN collector_units cu ON cu.id = latest_task.collector_unit_id
      WHERE c.id = $1
        AND (c.zonal_office_id = $2 OR (c.zonal_office_id IS NULL AND c.collection_area_id IS NULL))
      GROUP BY c.id, cit.name, cit.email, ca.name, cu.id, cu.unit_code, cu.name
    `,
    [complaintId, zonalOfficeId]
  );

  const row = res.rows[0];
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    complaintNumber: row.complaint_number,
    citizenName: row.citizen_name,
    citizenEmail: row.citizen_email,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    address: row.address,
    landmark: row.landmark,
    collectionAreaId: row.collection_area_id,
    collectionAreaName: row.collection_area_name,
    zonalOfficeId: row.zonal_office_id,
    wasteCategory: row.waste_category,
    description: row.description,
    priority: row.priority,
    status: row.status,
    requiresGeographicAllocation: row.collection_area_id === null,
    photos: mapComplaintPhotoPaths(row.id, row.photo_urls),
    assignedUnitId: row.assigned_unit_id,
    assignedUnitCode: row.assigned_unit_code,
    assignedUnitName: row.assigned_unit_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at,
  };
}

export async function getZonalComplaintPhotoPath(
  zonalOfficeId: string,
  complaintId: string,
  filename: string
): Promise<string | null> {
  const photoUrl = `/uploads/complaints/${filename}`;
  const res = await query<{ photo_url: string }>(
    `
      SELECT cp.photo_url
      FROM complaint_photos cp
      JOIN complaints c ON c.id = cp.complaint_id
      WHERE c.id = $1
        AND (c.zonal_office_id = $2 OR (c.zonal_office_id IS NULL AND c.collection_area_id IS NULL))
        AND cp.photo_url = $3
      LIMIT 1
    `,
    [complaintId, zonalOfficeId, photoUrl]
  );

  return res.rows[0]?.photo_url ?? null;
}

export async function assignComplaintToArea(
  zonalOfficeId: string,
  officerId: string,
  complaintId: string,
  collectionAreaId: string,
  ipAddress?: string
): Promise<ZonalComplaintSummary> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const areaRes = await client.query<{ id: string; name: string; zonal_office_id: string }>(
      `
        SELECT id, name, zonal_office_id
        FROM collection_areas
        WHERE id = $1 AND zonal_office_id = $2 AND is_active = true
      `,
      [collectionAreaId, zonalOfficeId]
    );
    const area = areaRes.rows[0];
    if (!area) {
      throw new AppError('Collection area not found or inactive in your zonal office', 404);
    }

    const existingRes = await client.query<{
      id: string;
      collection_area_id: string | null;
      zonal_office_id: string | null;
    }>(
      `
        SELECT id, collection_area_id, zonal_office_id
        FROM complaints
        WHERE id = $1
          AND (zonal_office_id = $2 OR (zonal_office_id IS NULL AND collection_area_id IS NULL))
        FOR UPDATE
      `,
      [complaintId, zonalOfficeId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('Complaint not found or belongs to another zonal office', 404);
    }

    await client.query(
      `
        UPDATE complaints
        SET collection_area_id = $1,
            zonal_office_id = $2,
            updated_at = NOW()
        WHERE id = $3
      `,
      [area.id, zonalOfficeId, complaintId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'complaint.geographic_allocation_resolved',
      entityType: 'complaint',
      entityId: complaintId,
      oldData: {
        collectionAreaId: existing.collection_area_id,
        zonalOfficeId: existing.zonal_office_id,
      },
      newData: {
        collectionAreaId: area.id,
        collectionAreaName: area.name,
        zonalOfficeId,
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

  await tryAllocateComplaint(complaintId);

  const updated = await getZonalComplaintDetail(zonalOfficeId, complaintId);
  if (!updated) {
    throw new AppError('Complaint not found after allocation', 404);
  }
  return updated;
}
