import path from 'path';
import { getClient, query } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { ActorType } from '../../types';
import { recordAuditLog } from '../../utils/audit';
import { tryAllocateComplaint } from '../allocation/allocation.service';

export interface ZonalDisputeItem {
  complaintId: string;
  complaintNumber: string;
  taskId: string | null;
  status: string;
  wasteCategory: string;
  address: string | null;
  latitude: number;
  longitude: number;
  citizenName: string;
  citizenEmail: string;
  citizenPhone: string | null;
  completedAt: Date | null;
  evidenceGps: {
    latitude: number;
    longitude: number;
    capturedAt: Date | null;
  } | null;
  collectorUnit: {
    id: string;
    unitCode: string;
    name: string;
    driverName: string | null;
    vehicleReg: string | null;
  } | null;
  originalPhotos: string[];
  completionPhotos: string[];
  disputePhotos: string[];
  disputeReason: string | null;
  officerDecision: string | null;
  officerNotes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ZonalTaskItem {
  id: string;
  complaintId: string;
  complaintNumber: string;
  wasteCategory: string;
  priority: string;
  status: string;
  priorityScore: number;
  address: string | null;
  collectionAreaName: string | null;
  unitId: string | null;
  unitCode: string | null;
  unitName: string | null;
  driverName: string | null;
  vehicleReg: string | null;
  assignedAt: Date | null;
  startedAt: Date | null;
  arrivedAt: Date | null;
  completedAt: Date | null;
  completionDeadline: Date | null;
  isEscalated: boolean;
  createdAt: Date;
}

export interface ZonalAnalyticsData {
  areaPerformance: Array<{
    areaId: string;
    areaName: string;
    areaCode: string;
    totalComplaints: number;
    resolvedComplaints: number;
    disputedComplaints: number;
  }>;
  unitPerformance: Array<{
    unitId: string;
    unitCode: string;
    unitName: string;
    driverName: string | null;
    completedTasks: number;
    pendingTasks: number;
    dutyStatus: string;
  }>;
  categoryBreakdown: Array<{
    wasteCategory: string;
    count: number;
  }>;
}

export interface ZonalSettingsInfo {
  office: {
    id: string;
    name: string;
    code: string;
    address: string;
    city: string;
    state: string;
    phone: string | null;
    email: string | null;
    isActive: boolean;
  };
  staff: Array<{
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
  }>;
}

function mapZonalPhotos(complaintId: string, urls: string[] | null): string[] {
  return (urls ?? []).map(
    (u) => `/api/v1/zonal/complaints/${complaintId}/photos/${path.basename(u)}`
  );
}

export async function listZonalDisputes(zonalOfficeId: string): Promise<ZonalDisputeItem[]> {
  const res = await query<{
    complaint_id: string;
    complaint_number: string;
    task_id: string | null;
    status: string;
    waste_category: string;
    address: string | null;
    latitude: number;
    longitude: number;
    citizen_name: string;
    citizen_email: string;
    citizen_phone: string | null;
    completed_at: Date | null;
    evidence_lat: number | null;
    evidence_lng: number | null;
    evidence_captured_at: Date | null;
    unit_id: string | null;
    unit_code: string | null;
    unit_name: string | null;
    driver_name: string | null;
    vehicle_reg: string | null;
    original_photos: string[];
    completion_photos: string[];
    dispute_photos: string[];
    dispute_reason: string | null;
    officer_decision: string | null;
    officer_notes: string | null;
    created_at: Date;
    updated_at: Date;
  }>(
    `
      SELECT
        c.id AS complaint_id,
        c.complaint_number,
        ct.id AS task_id,
        c.status::text AS status,
        c.waste_category::text AS waste_category,
        c.address,
        ST_Y(c.location::geometry) AS latitude,
        ST_X(c.location::geometry) AS longitude,
        cit.name AS citizen_name,
        cit.email AS citizen_email,
        cit.phone AS citizen_phone,
        ct.completed_at,
        ST_Y(te.location::geometry) AS evidence_lat,
        ST_X(te.location::geometry) AS evidence_lng,
        te.captured_at AS evidence_captured_at,
        cu.id AS unit_id,
        cu.unit_code,
        cu.name AS unit_name,
        d.name AS driver_name,
        v.registration_number AS vehicle_reg,
        COALESCE(
          (SELECT array_agg(cp.photo_url ORDER BY cp.uploaded_at)
           FROM complaint_photos cp WHERE cp.complaint_id = c.id AND cp.photo_type = 'original'),
          ARRAY[]::text[]
        ) AS original_photos,
        COALESCE(
          (SELECT array_agg(cp.photo_url ORDER BY cp.uploaded_at)
           FROM complaint_photos cp WHERE cp.complaint_id = c.id AND cp.photo_type = 'completion'),
          ARRAY[]::text[]
        ) AS completion_photos,
        COALESCE(
          (SELECT array_agg(cp.photo_url ORDER BY cp.uploaded_at)
           FROM complaint_photos cp WHERE cp.complaint_id = c.id AND cp.photo_type = 'dispute'),
          ARRAY[]::text[]
        ) AS dispute_photos,
        cv.dispute_reason,
        cv.officer_decision::text AS officer_decision,
        cv.officer_notes,
        c.created_at,
        c.updated_at
      FROM complaints c
      JOIN citizens cit ON cit.id = c.citizen_id
      LEFT JOIN LATERAL (
        SELECT * FROM collection_tasks t
        WHERE t.complaint_id = c.id AND t.status <> 'cancelled'
        ORDER BY t.created_at DESC
        LIMIT 1
      ) ct ON true
      LEFT JOIN collector_units cu ON cu.id = ct.collector_unit_id
      LEFT JOIN drivers d ON d.id = COALESCE(cu.current_driver_id, ct.assigned_driver_id)
      LEFT JOIN vehicles v ON v.id = COALESCE(cu.current_vehicle_id, ct.assigned_vehicle_id)
      LEFT JOIN LATERAL (
        SELECT location, captured_at
        FROM task_evidence
        WHERE task_id = ct.id AND evidence_type = 'after_photo'
        ORDER BY uploaded_at DESC
        LIMIT 1
      ) te ON true
      LEFT JOIN LATERAL (
        SELECT * FROM completion_verifications v_inner
        WHERE v_inner.complaint_id = c.id
        ORDER BY v_inner.created_at DESC
        LIMIT 1
      ) cv ON true
      WHERE c.zonal_office_id = $1
        AND c.status IN ('disputed', 'awaiting_verification')
      ORDER BY
        CASE WHEN c.status = 'disputed' THEN 0 ELSE 1 END ASC,
        c.updated_at DESC
    `,
    [zonalOfficeId]
  );

  return res.rows.map((r) => ({
    complaintId: r.complaint_id,
    complaintNumber: r.complaint_number,
    taskId: r.task_id,
    status: r.status,
    wasteCategory: r.waste_category,
    address: r.address,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    citizenName: r.citizen_name,
    citizenEmail: r.citizen_email,
    citizenPhone: r.citizen_phone,
    completedAt: r.completed_at,
    evidenceGps:
      r.evidence_lat !== null && r.evidence_lng !== null
        ? {
            latitude: Number(r.evidence_lat),
            longitude: Number(r.evidence_lng),
            capturedAt: r.evidence_captured_at,
          }
        : null,
    collectorUnit: r.unit_id
      ? {
          id: r.unit_id,
          unitCode: r.unit_code ?? '',
          name: r.unit_name ?? '',
          driverName: r.driver_name,
          vehicleReg: r.vehicle_reg,
        }
      : null,
    originalPhotos: mapZonalPhotos(r.complaint_id, r.original_photos),
    completionPhotos: mapZonalPhotos(r.complaint_id, r.completion_photos),
    disputePhotos: mapZonalPhotos(r.complaint_id, r.dispute_photos),
    disputeReason: r.dispute_reason,
    officerDecision: r.officer_decision,
    officerNotes: r.officer_notes,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function adjudicateDispute(
  zonalOfficeId: string,
  officerId: string,
  complaintId: string,
  decision: 'accept_completion' | 'reopen' | 'needs_inspection',
  officerNotes: string,
  ipAddress?: string
): Promise<{ complaintId: string; status: string; decision: string }> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const complaintRes = await client.query<{
      id: string;
      status: string;
      citizen_id: string;
      complaint_number: string;
    }>(
      `
        SELECT id, status::text AS status, citizen_id, complaint_number
        FROM complaints
        WHERE id = $1 AND zonal_office_id = $2
        FOR UPDATE
      `,
      [complaintId, zonalOfficeId]
    );
    const complaint = complaintRes.rows[0];
    if (!complaint) {
      throw new AppError('Complaint not found in your zonal office', 404);
    }

    const taskRes = await client.query<{ id: string }>(
      `
        SELECT id FROM collection_tasks
        WHERE complaint_id = $1 AND status <> 'cancelled'
        ORDER BY created_at DESC
        LIMIT 1
      `,
      [complaintId]
    );
    const taskId = taskRes.rows[0]?.id ?? null;

    const nextComplaintStatus =
      decision === 'accept_completion'
        ? 'verified'
        : decision === 'reopen'
          ? 'reopened'
          : 'disputed';

    await client.query(
      `
        UPDATE complaints
        SET status = $1::complaint_status_enum,
            resolved_at = CASE WHEN $1 = 'verified' THEN NOW() ELSE NULL END,
            updated_at = NOW()
        WHERE id = $2
      `,
      [nextComplaintStatus, complaintId]
    );

    if (taskId) {
      const existingVer = await client.query<{ id: string }>(
        `SELECT id FROM completion_verifications WHERE complaint_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [complaintId]
      );
      if (existingVer.rows[0]) {
        await client.query(
          `
            UPDATE completion_verifications
            SET officer_decision = $1::officer_decision_enum,
                officer_notes = $2,
                decided_at = NOW()
            WHERE id = $3
          `,
          [decision, officerNotes.trim(), existingVer.rows[0].id]
        );
      } else {
        await client.query(
          `
            INSERT INTO completion_verifications (
              task_id, complaint_id, verified_by_type, verified_by_id,
              decision, officer_decision, officer_notes, decided_at
            )
            VALUES ($1, $2, 'office_user', $3, $4::verification_decision, $5::officer_decision_enum, $6, NOW())
          `,
          [
            taskId,
            complaintId,
            officerId,
            decision === 'accept_completion' ? 'accepted' : 'disputed',
            decision,
            officerNotes.trim(),
          ]
        );
      }
    }

    await client.query(
      `
        INSERT INTO notifications (recipient_type, recipient_id, title, body, type, data)
        VALUES ('citizen', $1, $2, $3, 'complaint_update', $4::jsonb)
      `,
      [
        complaint.citizen_id,
        `Update on ${complaint.complaint_number}`,
        decision === 'accept_completion'
          ? 'Zonal office confirmed your complaint is resolved.'
          : decision === 'reopen'
            ? 'Your complaint has been reopened for fresh collection.'
            : 'Zonal office scheduled an inspection for your complaint.',
        JSON.stringify({ complaintId, decision }),
      ]
    );

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: `complaint.dispute_${decision}`,
      entityType: 'complaint',
      entityId: complaintId,
      oldData: { status: complaint.status },
      newData: { status: nextComplaintStatus, officerNotes: officerNotes.trim() },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');

    if (decision === 'reopen') {
      await tryAllocateComplaint(complaintId);
    }

    return {
      complaintId,
      status: nextComplaintStatus,
      decision,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function listZonalTasks(zonalOfficeId: string): Promise<ZonalTaskItem[]> {
  const res = await query<{
    id: string;
    complaint_id: string;
    complaint_number: string;
    waste_category: string;
    priority: string;
    status: string;
    priority_score: number;
    address: string | null;
    collection_area_name: string | null;
    unit_id: string | null;
    unit_code: string | null;
    unit_name: string | null;
    driver_name: string | null;
    vehicle_reg: string | null;
    assigned_at: Date | null;
    started_at: Date | null;
    arrived_at: Date | null;
    completed_at: Date | null;
    completion_deadline: Date | null;
    is_escalated: boolean | null;
    created_at: Date;
  }>(
    `
      SELECT
        ct.id,
        ct.complaint_id,
        c.complaint_number,
        c.waste_category::text AS waste_category,
        c.priority::text AS priority,
        ct.status::text AS status,
        ct.priority_score,
        c.address,
        ca.name AS collection_area_name,
        cu.id AS unit_id,
        cu.unit_code,
        cu.name AS unit_name,
        d.name AS driver_name,
        v.registration_number AS vehicle_reg,
        ct.assigned_at,
        ct.started_at,
        ct.arrived_at,
        ct.completed_at,
        ts.completion_deadline,
        ts.is_escalated,
        ct.created_at
      FROM collection_tasks ct
      JOIN complaints c ON c.id = ct.complaint_id
      LEFT JOIN collection_areas ca ON ca.id = c.collection_area_id
      LEFT JOIN collector_units cu ON cu.id = ct.collector_unit_id
      LEFT JOIN drivers d ON d.id = COALESCE(cu.current_driver_id, ct.assigned_driver_id)
      LEFT JOIN vehicles v ON v.id = COALESCE(cu.current_vehicle_id, ct.assigned_vehicle_id)
      LEFT JOIN LATERAL (
        SELECT location, captured_at
        FROM task_evidence
        WHERE task_id = ct.id AND evidence_type = 'after_photo'
        ORDER BY uploaded_at DESC
        LIMIT 1
      ) te ON true
      LEFT JOIN task_sla ts ON ts.task_id = ct.id
      WHERE ct.zonal_office_id = $1
      ORDER BY
        CASE WHEN ct.status IN ('pending', 'assigned', 'en_route', 'arrived', 'in_progress') THEN 0 ELSE 1 END ASC,
        ct.priority_score DESC,
        ct.created_at DESC
      LIMIT 100
    `,
    [zonalOfficeId]
  );

  return res.rows.map((r) => ({
    id: r.id,
    complaintId: r.complaint_id,
    complaintNumber: r.complaint_number,
    wasteCategory: r.waste_category,
    priority: r.priority,
    status: r.status,
    priorityScore: r.priority_score,
    address: r.address,
    collectionAreaName: r.collection_area_name,
    unitId: r.unit_id,
    unitCode: r.unit_code,
    unitName: r.unit_name,
    driverName: r.driver_name,
    vehicleReg: r.vehicle_reg,
    assignedAt: r.assigned_at,
    startedAt: r.started_at,
    arrivedAt: r.arrived_at,
    completedAt: r.completed_at,
    completionDeadline: r.completion_deadline,
    isEscalated: Boolean(r.is_escalated),
    createdAt: r.created_at,
  }));
}

export async function getZonalAnalytics(zonalOfficeId: string): Promise<ZonalAnalyticsData> {
  const [areaRes, unitRes, catRes] = await Promise.all([
    query<{
      area_id: string;
      area_name: string;
      area_code: string;
      total_complaints: string;
      resolved_complaints: string;
      disputed_complaints: string;
    }>(
      `
        SELECT
          ca.id AS area_id,
          ca.name AS area_name,
          ca.code AS area_code,
          COUNT(c.id)::text AS total_complaints,
          COUNT(c.id) FILTER (WHERE c.status IN ('completed', 'verified', 'closed'))::text AS resolved_complaints,
          COUNT(c.id) FILTER (WHERE c.status = 'disputed')::text AS disputed_complaints
        FROM collection_areas ca
        LEFT JOIN complaints c ON c.collection_area_id = ca.id
        WHERE ca.zonal_office_id = $1
        GROUP BY ca.id, ca.name, ca.code
        ORDER BY total_complaints DESC, ca.name ASC
      `,
      [zonalOfficeId]
    ),
    query<{
      unit_id: string;
      unit_code: string;
      unit_name: string;
      driver_name: string | null;
      completed_tasks: string;
      pending_tasks: string;
      duty_status: string;
    }>(
      `
        SELECT
          cu.id AS unit_id,
          cu.unit_code,
          cu.name AS unit_name,
          d.name AS driver_name,
          COUNT(ct.id) FILTER (WHERE ct.status = 'completed')::text AS completed_tasks,
          COUNT(ct.id) FILTER (WHERE ct.status IN ('pending', 'assigned', 'en_route', 'arrived', 'in_progress'))::text AS pending_tasks,
          cu.duty_status::text AS duty_status
        FROM collector_units cu
        LEFT JOIN drivers d ON d.id = cu.current_driver_id
        LEFT JOIN collection_tasks ct ON ct.collector_unit_id = cu.id
        WHERE cu.zonal_office_id = $1
        GROUP BY cu.id, cu.unit_code, cu.name, d.name, cu.duty_status
        ORDER BY completed_tasks DESC, cu.unit_code ASC
      `,
      [zonalOfficeId]
    ),
    query<{ waste_category: string; count: string }>(
      `
        SELECT waste_category::text AS waste_category, COUNT(*)::text AS count
        FROM complaints
        WHERE zonal_office_id = $1
        GROUP BY waste_category
        ORDER BY count DESC
      `,
      [zonalOfficeId]
    ),
  ]);

  return {
    areaPerformance: areaRes.rows.map((r) => ({
      areaId: r.area_id,
      areaName: r.area_name,
      areaCode: r.area_code,
      totalComplaints: Number(r.total_complaints),
      resolvedComplaints: Number(r.resolved_complaints),
      disputedComplaints: Number(r.disputed_complaints),
    })),
    unitPerformance: unitRes.rows.map((r) => ({
      unitId: r.unit_id,
      unitCode: r.unit_code,
      unitName: r.unit_name,
      driverName: r.driver_name,
      completedTasks: Number(r.completed_tasks),
      pendingTasks: Number(r.pending_tasks),
      dutyStatus: r.duty_status,
    })),
    categoryBreakdown: catRes.rows.map((r) => ({
      wasteCategory: r.waste_category,
      count: Number(r.count),
    })),
  };
}

export async function getZonalSettings(zonalOfficeId: string): Promise<ZonalSettingsInfo> {
  const [officeRes, staffRes] = await Promise.all([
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
    }>(
      `
        SELECT id, name, code, address, city, state, phone, email, is_active
        FROM zonal_offices
        WHERE id = $1
      `,
      [zonalOfficeId]
    ),
    query<{
      id: string;
      name: string;
      email: string;
      role: string;
      is_active: boolean;
    }>(
      `
        SELECT id, name, email, role::text AS role, is_active
        FROM office_users
        WHERE zonal_office_id = $1
        ORDER BY role ASC, name ASC
      `,
      [zonalOfficeId]
    ),
  ]);

  const office = officeRes.rows[0];
  if (!office) {
    throw new AppError('Zonal office record not found', 404);
  }

  return {
    office: {
      id: office.id,
      name: office.name,
      code: office.code,
      address: office.address,
      city: office.city,
      state: office.state,
      phone: office.phone,
      email: office.email,
      isActive: office.is_active,
    },
    staff: staffRes.rows.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      role: s.role,
      isActive: s.is_active,
    })),
  };
}
