import { PoolClient } from 'pg';
import path from 'path';
import { getClient, query } from '../../config/database';
import { getIO } from '../../config/socket';
import { ActorType } from '../../types';
import { AppError } from '../../middleware/errorHandler';
import { recordAuditLog } from '../../utils/audit';
import { ComplaintPayload } from './complaint.validation';
import { AreaAllocation, getAllocationState } from './complaint.allocation';
import { tryAllocateComplaint } from '../allocation/allocation.service';

interface ComplaintRow {
  id: string;
  complaint_number: string;
  latitude: number | string;
  longitude: number | string;
  address: string | null;
  collection_area_id: string | null;
  zonal_office_id: string | null;
  collection_area_name: string | null;
  waste_category: string;
  description: string | null;
  priority: string;
  status: string;
  created_at: Date;
  updated_at: Date;
  resolved_at: Date | null;
  photo_urls: string[] | null;
  completion_photo_urls?: string[] | null;
  dispute_photo_urls?: string[] | null;
  completed_at?: Date | null;
  unit_code?: string | null;
  unit_name?: string | null;
  verification_decision?: string | null;
  dispute_reason?: string | null;
  officer_decision?: string | null;
  officer_notes?: string | null;
  decided_at?: Date | null;
}

export interface CitizenComplaint {
  id: string;
  complaintNumber: string;
  location: { latitude: number; longitude: number };
  address: string | null;
  collectionAreaId: string | null;
  collectionAreaName: string | null;
  zonalOfficeId: string | null;
  wasteCategory: string;
  description: string | null;
  priority: string;
  status: string;
  requiresGeographicAllocation: boolean;
  photos: string[];
  completionPhotos: string[];
  disputePhotos: string[];
  completedAt: Date | null;
  collectorUnit: { unitCode: string; unitName: string } | null;
  verification: {
    decision: string;
    disputeReason: string | null;
    officerDecision: string | null;
    officerNotes: string | null;
    decidedAt: Date | null;
  } | null;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
}

function mapPhotoEndpoints(complaintId: string, urls?: string[] | null): string[] {
  return (urls ?? []).map(
    (photoUrl) => `/api/v1/citizen/complaints/${complaintId}/photos/${path.basename(photoUrl)}`
  );
}

function mapComplaint(row: ComplaintRow): CitizenComplaint {
  const allocation = getAllocationState(
    row.collection_area_id && row.zonal_office_id
      ? {
          collectionAreaId: row.collection_area_id,
          zonalOfficeId: row.zonal_office_id,
        }
      : null
  );

  return {
    id: row.id,
    complaintNumber: row.complaint_number,
    location: {
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
    },
    address: row.address,
    collectionAreaId: allocation.collectionAreaId,
    collectionAreaName: row.collection_area_name,
    zonalOfficeId: allocation.zonalOfficeId,
    wasteCategory: row.waste_category,
    description: row.description,
    priority: row.priority,
    status: row.status,
    requiresGeographicAllocation: allocation.requiresGeographicAllocation,
    photos: mapPhotoEndpoints(row.id, row.photo_urls),
    completionPhotos: mapPhotoEndpoints(row.id, row.completion_photo_urls),
    disputePhotos: mapPhotoEndpoints(row.id, row.dispute_photo_urls),
    completedAt: row.completed_at ?? null,
    collectorUnit: row.unit_code
      ? { unitCode: row.unit_code, unitName: row.unit_name ?? '' }
      : null,
    verification: row.verification_decision
      ? {
          decision: row.verification_decision,
          disputeReason: row.dispute_reason ?? null,
          officerDecision: row.officer_decision ?? null,
          officerNotes: row.officer_notes ?? null,
          decidedAt: row.decided_at ?? null,
        }
      : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resolvedAt: row.resolved_at,
  };
}

async function findContainingArea(
  client: PoolClient,
  latitude: number,
  longitude: number
): Promise<AreaAllocation | null> {
  const result = await client.query<{
    collection_area_id: string;
    zonal_office_id: string;
  }>(
    `
      SELECT ca.id AS collection_area_id, ca.zonal_office_id
      FROM collection_areas ca
      JOIN zonal_offices zo ON zo.id = ca.zonal_office_id AND zo.is_active = true
      WHERE ca.is_active = true
        AND ca.boundary IS NOT NULL
        AND ST_Covers(
          ca.boundary::geometry,
          ST_SetSRID(ST_MakePoint($1, $2), 4326)
        )
      ORDER BY ST_Area(ca.boundary::geometry) ASC
      LIMIT 1
    `,
    [longitude, latitude]
  );
  const row = result.rows[0];

  return row
    ? { collectionAreaId: row.collection_area_id, zonalOfficeId: row.zonal_office_id }
    : null;
}

async function findResponsibleZonalOffice(
  client: PoolClient,
  latitude: number,
  longitude: number
): Promise<string | null> {
  const coveringZone = await client.query<{ id: string }>(
    `
      SELECT id
      FROM zonal_offices
      WHERE is_active = true
        AND jurisdiction_polygon IS NOT NULL
        AND ST_Covers(
          jurisdiction_polygon::geometry,
          ST_SetSRID(ST_MakePoint($1, $2), 4326)
        )
      ORDER BY ST_Area(jurisdiction_polygon::geometry) ASC
      LIMIT 1
    `,
    [longitude, latitude]
  );
  if (coveringZone.rows[0]) {
    return coveringZone.rows[0].id;
  }

  return null;
}

export interface UploadedComplaintPhoto {
  url: string;
  imageHash?: string;
  perceptualHash?: string;
}

export async function findDuplicateComplaintPhoto(
  hashes: Array<{ imageHash: string; perceptualHash: string }>
): Promise<boolean> {
  if (hashes.length === 0) {
    return false;
  }

  const imageHashes = hashes.map((h) => h.imageHash);
  const perceptualHashes = hashes.map((h) => h.perceptualHash);

  const dupRes = await query<{ id: string }>(
    `
      SELECT cp.id
      FROM complaint_photos cp
      WHERE cp.photo_type = 'original'
        AND (
          (cp.image_hash IS NOT NULL AND cp.image_hash = ANY($1::varchar[]))
          OR (cp.perceptual_hash IS NOT NULL AND cp.perceptual_hash = ANY($2::varchar[]))
        )
      LIMIT 1
    `,
    [imageHashes, perceptualHashes]
  );

  return dupRes.rows.length > 0;
}

export async function createCitizenComplaint(
  citizenId: string,
  payload: ComplaintPayload,
  photos: Array<string | UploadedComplaintPhoto>
): Promise<CitizenComplaint> {
  const client = await getClient();

  try {
    await client.query('BEGIN');
    const allocation = await findContainingArea(
      client,
      payload.latitude,
      payload.longitude
    );
    const allocationState = getAllocationState(allocation);
    if (!allocationState.zonalOfficeId) {
      allocationState.zonalOfficeId = await findResponsibleZonalOffice(
        client,
        payload.latitude,
        payload.longitude
      );
    }
    const insert = await client.query<ComplaintRow>(
      `
        INSERT INTO complaints (
          citizen_id, location, collection_area_id, zonal_office_id, waste_category, description
        )
        VALUES (
          $1,
          ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
          $4,
          $5,
          $6::waste_category_enum,
          $7
        )
        RETURNING
          id, complaint_number,
          ST_Y(location::geometry) AS latitude,
          ST_X(location::geometry) AS longitude,
          address, collection_area_id, zonal_office_id, waste_category::text, description,
          priority::text, status::text, created_at, updated_at, resolved_at
      `,
      [
        citizenId,
        payload.longitude,
        payload.latitude,
        allocationState.collectionAreaId,
        allocationState.zonalOfficeId,
        payload.wasteCategory,
        payload.description ?? null,
      ]
    );
    const complaint = insert.rows[0];

    for (const photo of photos) {
      const normalized =
        typeof photo === 'string' ? { url: photo } : photo;
      await client.query(
        `
          INSERT INTO complaint_photos (
            complaint_id, photo_url, photo_type, uploaded_by_type, uploaded_by_id,
            image_hash, perceptual_hash
          )
          VALUES ($1, $2, 'original', 'citizen', $3, $4, $5)
        `,
        [
          complaint.id,
          normalized.url,
          citizenId,
          normalized.imageHash ?? null,
          normalized.perceptualHash ?? null,
        ]
      );
    }

    if (allocationState.requiresGeographicAllocation) {
      await recordAuditLog(client, {
        actorType: ActorType.SYSTEM,
        actorId: null,
        action: 'complaint.pending_geographic_allocation',
        entityType: 'complaint',
        entityId: complaint.id,
        newData: { latitude: payload.latitude, longitude: payload.longitude },
      });
    }

    await client.query('COMMIT');

    let finalStatus = complaint.status;
    if (!allocationState.requiresGeographicAllocation) {
      const allocationResult = await tryAllocateComplaint(complaint.id);
      if (allocationResult.allocated) {
        finalStatus = 'assigned';
      }
    }

    return mapComplaint({
      ...complaint,
      status: finalStatus,
      collection_area_name: null,
      photo_urls: photos.map((p) => (typeof p === 'string' ? p : p.url)),
    });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

const citizenComplaintSelect = `
  SELECT
    c.id, c.complaint_number,
    ST_Y(c.location::geometry) AS latitude,
    ST_X(c.location::geometry) AS longitude,
    c.address, c.collection_area_id, c.zonal_office_id, ca.name AS collection_area_name,
    c.waste_category::text, c.description, c.priority::text, c.status::text,
    c.created_at, c.updated_at, c.resolved_at,
    COALESCE(
      array_agg(cp.photo_url ORDER BY cp.uploaded_at) FILTER (WHERE cp.id IS NOT NULL AND cp.photo_type = 'original'),
      ARRAY[]::text[]
    ) AS photo_urls,
    COALESCE(
      array_agg(cp.photo_url ORDER BY cp.uploaded_at) FILTER (WHERE cp.id IS NOT NULL AND cp.photo_type = 'completion'),
      ARRAY[]::text[]
    ) AS completion_photo_urls,
    COALESCE(
      array_agg(cp.photo_url ORDER BY cp.uploaded_at) FILTER (WHERE cp.id IS NOT NULL AND cp.photo_type = 'dispute'),
      ARRAY[]::text[]
    ) AS dispute_photo_urls,
    latest_task.completed_at,
    cu.unit_code,
    cu.name AS unit_name,
    cv.decision::text AS verification_decision,
    cv.dispute_reason,
    cv.officer_decision::text AS officer_decision,
    cv.officer_notes,
    cv.decided_at
  FROM complaints c
  LEFT JOIN collection_areas ca ON ca.id = c.collection_area_id
  LEFT JOIN complaint_photos cp ON cp.complaint_id = c.id
  LEFT JOIN LATERAL (
    SELECT ct.collector_unit_id, ct.completed_at
    FROM collection_tasks ct
    WHERE ct.complaint_id = c.id AND ct.status <> 'cancelled'
    ORDER BY ct.created_at DESC
    LIMIT 1
  ) latest_task ON true
  LEFT JOIN collector_units cu ON cu.id = latest_task.collector_unit_id
  LEFT JOIN LATERAL (
    SELECT decision, dispute_reason, officer_decision, officer_notes, decided_at
    FROM completion_verifications
    WHERE complaint_id = c.id
    ORDER BY created_at DESC
    LIMIT 1
  ) cv ON true
`;

export async function listCitizenComplaints(
  citizenId: string,
  page: number,
  limit: number
): Promise<{ complaints: CitizenComplaint[]; total: number }> {
  const [complaintsResult, countResult] = await Promise.all([
    query<ComplaintRow>(
      `${citizenComplaintSelect}
        WHERE c.citizen_id = $1
        GROUP BY c.id, ca.name, latest_task.completed_at, cu.unit_code, cu.name,
                 cv.decision, cv.dispute_reason, cv.officer_decision, cv.officer_notes, cv.decided_at
        ORDER BY c.created_at DESC
        LIMIT $2 OFFSET $3`,
      [citizenId, limit, (page - 1) * limit]
    ),
    query<{ total: string }>('SELECT COUNT(*)::text AS total FROM complaints WHERE citizen_id = $1', [
      citizenId,
    ]),
  ]);

  return {
    complaints: complaintsResult.rows.map(mapComplaint),
    total: Number(countResult.rows[0]?.total ?? 0),
  };
}

export async function getCitizenComplaint(
  citizenId: string,
  complaintId: string
): Promise<CitizenComplaint | null> {
  const result = await query<ComplaintRow>(
    `${citizenComplaintSelect}
      WHERE c.id = $1 AND c.citizen_id = $2
      GROUP BY c.id, ca.name, latest_task.completed_at, cu.unit_code, cu.name,
               cv.decision, cv.dispute_reason, cv.officer_decision, cv.officer_notes, cv.decided_at`,
    [complaintId, citizenId]
  );
  const row = result.rows[0];
  return row ? mapComplaint(row) : null;
}

export async function getCitizenComplaintPhotoPath(
  citizenId: string,
  complaintId: string,
  filename: string
): Promise<string | null> {
  const photoUrl = `/uploads/complaints/${filename}`;
  const result = await query<{ photo_url: string }>(
    `
      SELECT cp.photo_url
      FROM complaint_photos cp
      JOIN complaints c ON c.id = cp.complaint_id
      WHERE c.id = $1 AND c.citizen_id = $2 AND cp.photo_url = $3
      LIMIT 1
    `,
    [complaintId, citizenId, photoUrl]
  );
  return result.rows[0]?.photo_url ?? null;
}

async function notifyZonalOfficeStaff(
  client: PoolClient,
  zonalOfficeId: string | null,
  title: string,
  body: string,
  data: Record<string, unknown>
): Promise<void> {
  if (!zonalOfficeId) return;
  const staffRes = await client.query<{ id: string }>(
    `SELECT id FROM office_users WHERE zonal_office_id = $1 AND is_active = true`,
    [zonalOfficeId]
  );

  for (const officer of staffRes.rows) {
    await client.query(
      `
        INSERT INTO notifications (recipient_type, recipient_id, title, body, type, data)
        VALUES ('office_user', $1, $2, $3, 'complaint_update', $4::jsonb)
      `,
      [officer.id, title, body, JSON.stringify(data)]
    );
  }
}

export async function confirmComplaintResolution(
  citizenId: string,
  complaintId: string,
  ipAddress?: string
): Promise<CitizenComplaint> {
  const client = await getClient();
  let zonalOfficeId: string | null = null;
  let assignedDriverId: string | null = null;
  let complaintNumber = '';

  try {
    await client.query('BEGIN');

    const compRes = await client.query<{
      id: string;
      citizen_id: string;
      complaint_number: string;
      zonal_office_id: string | null;
      status: string;
    }>(
      `
        SELECT id, citizen_id, complaint_number, zonal_office_id, status::text AS status
        FROM complaints
        WHERE id = $1 AND citizen_id = $2
        FOR UPDATE
      `,
      [complaintId, citizenId]
    );
    const complaint = compRes.rows[0];
    if (!complaint) {
      throw new AppError('Complaint not found', 404);
    }
    if (complaint.status === 'verified' || complaint.status === 'closed') {
      throw new AppError('Complaint resolution has already been confirmed', 409);
    }
    if (complaint.status !== 'awaiting_verification') {
      throw new AppError('Complaint is not currently awaiting verification', 400);
    }

    const existingVer = await client.query<{ id: string }>(
      `SELECT id FROM completion_verifications WHERE complaint_id = $1 AND decision = 'accepted' LIMIT 1`,
      [complaintId]
    );
    if (existingVer.rows[0]) {
      throw new AppError('Complaint resolution has already been confirmed', 409);
    }

    const taskRes = await client.query<{
      id: string;
      collector_unit_id: string | null;
      assigned_driver_id: string | null;
    }>(
      `
        SELECT id, collector_unit_id, assigned_driver_id
        FROM collection_tasks
        WHERE complaint_id = $1 AND status = 'completed'
        ORDER BY completed_at DESC NULLS LAST, created_at DESC
        LIMIT 1
      `,
      [complaintId]
    );
    const task = taskRes.rows[0];
    if (!task) {
      throw new AppError('No completed collection task found for verification', 400);
    }

    await client.query(
      `
        INSERT INTO completion_verifications (
          task_id, complaint_id, verified_by_type, verified_by_id,
          decision, citizen_satisfied, decided_at
        )
        VALUES ($1, $2, 'citizen', $3, 'accepted', true, NOW())
      `,
      [task.id, complaintId, citizenId]
    );

    await client.query(
      `
        UPDATE complaints
        SET status = 'verified', resolved_at = NOW(), updated_at = NOW()
        WHERE id = $1
      `,
      [complaintId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.CITIZEN,
      actorId: citizenId,
      action: 'complaint.citizen_confirmed',
      entityType: 'complaint',
      entityId: complaintId,
      oldData: { status: complaint.status },
      newData: { status: 'verified', taskId: task.id },
      ipAddress: ipAddress ?? null,
    });

    zonalOfficeId = complaint.zonal_office_id;
    assignedDriverId = task.assigned_driver_id;
    complaintNumber = complaint.complaint_number;

    await notifyZonalOfficeStaff(
      client,
      zonalOfficeId,
      `Complaint ${complaintNumber} verified`,
      'Citizen confirmed that the garbage collection is resolved.',
      { complaintId, taskId: task.id, status: 'verified' }
    );

    if (assignedDriverId) {
      await client.query(
        `
          INSERT INTO notifications (recipient_type, recipient_id, title, body, type, data)
          VALUES ('driver', $1, $2, $3, 'complaint_update', $4::jsonb)
        `,
        [
          assignedDriverId,
          `Collection verified: ${complaintNumber}`,
          'The citizen confirmed your completed collection.',
          JSON.stringify({ complaintId, taskId: task.id }),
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

  const io = getIO();
  if (io) {
    if (zonalOfficeId) {
      io.to(`zone:${zonalOfficeId}`).emit('complaint:verified', { complaintId, complaintNumber });
    }
    if (assignedDriverId) {
      io.to(`user:${assignedDriverId}`).emit('complaint:verified', { complaintId, complaintNumber });
    }
  }

  const updated = await getCitizenComplaint(citizenId, complaintId);
  if (!updated) {
    throw new AppError('Complaint not found', 404);
  }
  return updated;
}

export async function disputeComplaintResolution(
  citizenId: string,
  complaintId: string,
  reason: string,
  disputePhotoUrls: string[],
  ipAddress?: string
): Promise<CitizenComplaint> {
  const client = await getClient();
  let zonalOfficeId: string | null = null;
  let complaintNumber = '';

  try {
    await client.query('BEGIN');

    const compRes = await client.query<{
      id: string;
      citizen_id: string;
      complaint_number: string;
      zonal_office_id: string | null;
      status: string;
    }>(
      `
        SELECT id, citizen_id, complaint_number, zonal_office_id, status::text AS status
        FROM complaints
        WHERE id = $1 AND citizen_id = $2
        FOR UPDATE
      `,
      [complaintId, citizenId]
    );
    const complaint = compRes.rows[0];
    if (!complaint) {
      throw new AppError('Complaint not found', 404);
    }
    if (complaint.status === 'disputed') {
      throw new AppError('A dispute has already been submitted for this complaint', 409);
    }
    if (complaint.status !== 'awaiting_verification') {
      throw new AppError('Only complaints awaiting verification can be disputed', 400);
    }

    const taskRes = await client.query<{ id: string }>(
      `
        SELECT id
        FROM collection_tasks
        WHERE complaint_id = $1 AND status = 'completed'
        ORDER BY completed_at DESC NULLS LAST, created_at DESC
        LIMIT 1
      `,
      [complaintId]
    );
    const task = taskRes.rows[0];
    if (!task) {
      throw new AppError('No completed collection task found to dispute', 400);
    }

    for (const photoUrl of disputePhotoUrls) {
      await client.query(
        `
          INSERT INTO complaint_photos (complaint_id, photo_url, photo_type, uploaded_by_type, uploaded_by_id)
          VALUES ($1, $2, 'dispute', 'citizen', $3)
        `,
        [complaintId, photoUrl, citizenId]
      );
    }

    await client.query(
      `
        INSERT INTO completion_verifications (
          task_id, complaint_id, verified_by_type, verified_by_id,
          decision, citizen_satisfied, dispute_reason, dispute_photo_url
        )
        VALUES ($1, $2, 'citizen', $3, 'disputed', false, $4, $5)
      `,
      [task.id, complaintId, citizenId, reason.trim(), disputePhotoUrls[0] ?? null]
    );

    await client.query(
      `
        UPDATE complaints
        SET status = 'disputed', updated_at = NOW()
        WHERE id = $1
      `,
      [complaintId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.CITIZEN,
      actorId: citizenId,
      action: 'complaint.citizen_disputed',
      entityType: 'complaint',
      entityId: complaintId,
      oldData: { status: complaint.status },
      newData: {
        status: 'disputed',
        taskId: task.id,
        reason: reason.trim(),
        disputePhotoCount: disputePhotoUrls.length,
      },
      ipAddress: ipAddress ?? null,
    });

    zonalOfficeId = complaint.zonal_office_id;
    complaintNumber = complaint.complaint_number;

    await notifyZonalOfficeStaff(
      client,
      zonalOfficeId,
      `Dispute filed on ${complaintNumber}`,
      `Citizen reported issue not resolved: ${reason.trim()}`,
      { complaintId, taskId: task.id, status: 'disputed' }
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  const io = getIO();
  if (io && zonalOfficeId) {
    io.to(`zone:${zonalOfficeId}`).emit('complaint:disputed', {
      complaintId,
      complaintNumber,
    });
  }

  const updated = await getCitizenComplaint(citizenId, complaintId);
  if (!updated) {
    throw new AppError('Complaint not found', 404);
  }
  return updated;
}

export async function listCitizenNotifications(citizenId: string): Promise<
  Array<{
    id: string;
    title: string;
    body: string;
    type: string;
    data: Record<string, unknown>;
    isRead: boolean;
    createdAt: Date;
  }>
> {
  const res = await query<{
    id: string;
    title: string;
    body: string;
    type: string;
    data: Record<string, unknown>;
    is_read: boolean;
    created_at: Date;
  }>(
    `
      SELECT id, title, body, type::text AS type, data, is_read, created_at
      FROM notifications
      WHERE recipient_type = 'citizen' AND recipient_id = $1
      ORDER BY created_at DESC
      LIMIT 30
    `,
    [citizenId]
  );

  return res.rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    type: r.type,
    data: r.data ?? {},
    isRead: r.is_read,
    createdAt: r.created_at,
  }));
}

export async function markCitizenNotificationRead(
  citizenId: string,
  notificationId: string
): Promise<void> {
  await query(
    `
      UPDATE notifications
      SET is_read = true, read_at = NOW()
      WHERE id = $1 AND recipient_type = 'citizen' AND recipient_id = $2
    `,
    [notificationId, citizenId]
  );
}
