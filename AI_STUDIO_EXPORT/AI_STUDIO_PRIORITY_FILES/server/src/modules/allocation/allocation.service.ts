import { getClient } from '../../config/database';
import { getIO } from '../../config/socket';
import { ActorType, VehicleType } from '../../types';
import { recordAuditLog } from '../../utils/audit';
import { logger } from '../../utils/logger';
import {
  type AllocationCandidate,
  computeComplaintPriorityScore,
  computeSlaDeadlines,
  MAX_PENDING_TASKS_PER_UNIT,
  selectBestCandidate,
} from './allocation.scoring';

export interface AllocationResult {
  allocated: boolean;
  taskId?: string;
  collectorUnitId?: string;
  unitCode?: string;
  driverId?: string;
  reason?: string;
}

/**
 * Attempts to automatically allocate a single complaint to the most suitable
 * eligible Collector Unit inside a PostgreSQL transaction.
 */
export async function tryAllocateComplaint(complaintId: string): Promise<AllocationResult> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const compRes = await client.query<{
      id: string;
      complaint_number: string;
      collection_area_id: string | null;
      zonal_office_id: string | null;
      waste_category: string;
      priority: string;
      status: string;
      created_at: Date;
    }>(
      `
        SELECT id, complaint_number, collection_area_id, zonal_office_id,
               waste_category::text AS waste_category, priority::text AS priority,
               status::text AS status, created_at
        FROM complaints
        WHERE id = $1
        FOR UPDATE
      `,
      [complaintId]
    );

    const complaint = compRes.rows[0];
    if (!complaint) {
      await client.query('ROLLBACK');
      return { allocated: false, reason: 'Complaint not found' };
    }

    if (!complaint.collection_area_id || !complaint.zonal_office_id) {
      await client.query('ROLLBACK');
      return { allocated: false, reason: 'Complaint has no collection area assigned' };
    }

    if (complaint.status !== 'submitted' && complaint.status !== 'reopened') {
      await client.query('ROLLBACK');
      return { allocated: false, reason: `Complaint status '${complaint.status}' is not awaiting allocation` };
    }

    const existingTask = await client.query<{ id: string }>(
      `
        SELECT id FROM collection_tasks
        WHERE complaint_id = $1 AND status IN ('pending', 'assigned', 'en_route', 'arrived', 'in_progress')
        LIMIT 1
      `,
      [complaintId]
    );
    if (existingTask.rows[0]) {
      await client.query('ROLLBACK');
      return { allocated: false, reason: 'Complaint already has an active task' };
    }

    // Query and lock eligible Collector Units authorized for this collection area
    const candidatesRes = await client.query<{
      unit_id: string;
      unit_code: string;
      driver_id: string;
      vehicle_id: string;
      vehicle_type: VehicleType;
      capacity_kg: string | null;
      distance_meters: number | null;
      pending_workload: string;
      remaining_shift_minutes: number | null;
    }>(
      `
        SELECT
          cu.id AS unit_id,
          cu.unit_code,
          cu.current_driver_id AS driver_id,
          cu.current_vehicle_id AS vehicle_id,
          v.vehicle_type::text AS vehicle_type,
          v.capacity_kg,
          (
            SELECT ST_Distance(
              c.location,
              COALESCE(
                (SELECT dl.location FROM driver_locations dl
                 WHERE dl.driver_id = cu.current_driver_id
                 ORDER BY dl.recorded_at DESC LIMIT 1),
                ST_Centroid(ca.boundary::geometry)::geography
              )
            )
            FROM complaints c
            JOIN collection_areas ca ON ca.id = c.collection_area_id
            WHERE c.id = $1
          ) AS distance_meters,
          (
            SELECT COUNT(*)
            FROM collection_tasks ct
            WHERE ct.collector_unit_id = cu.id
              AND ct.status IN ('assigned', 'en_route', 'arrived', 'in_progress')
          )::text AS pending_workload,
          (
            SELECT EXTRACT(EPOCH FROM (ds.end_time - (NOW() AT TIME ZONE 'Asia/Kolkata')::time)) / 60.0
            FROM driver_shifts ds
            WHERE ds.driver_id = cu.current_driver_id
              AND ds.is_active = true
              AND EXTRACT(ISODOW FROM (NOW() AT TIME ZONE 'Asia/Kolkata'))::int = ANY(ds.days_of_week)
            ORDER BY ds.end_time DESC
            LIMIT 1
          ) AS remaining_shift_minutes
        FROM collector_units cu
        JOIN drivers d ON d.id = cu.current_driver_id AND d.is_active = true
        JOIN vehicles v ON v.id = cu.current_vehicle_id AND v.is_active = true AND v.is_available = true
        JOIN location_sessions ls ON ls.driver_id = cu.current_driver_id AND ls.is_active = true
        JOIN collector_unit_area_assignments cua
          ON cua.collector_unit_id = cu.id
          AND cua.collection_area_id = $2
          AND cua.unassigned_at IS NULL
        WHERE cu.zonal_office_id = $3
          AND cu.is_active = true
          AND cu.is_available = true
          AND cu.duty_status <> 'off_duty'
        FOR UPDATE OF cu SKIP LOCKED
      `,
      [complaintId, complaint.collection_area_id, complaint.zonal_office_id]
    );

    const candidates: AllocationCandidate[] = candidatesRes.rows.map((r) => ({
      unitId: r.unit_id,
      unitCode: r.unit_code,
      driverId: r.driver_id,
      vehicleId: r.vehicle_id,
      vehicleType: r.vehicle_type,
      capacityKg: r.capacity_kg !== null ? Number(r.capacity_kg) : null,
      distanceMeters: r.distance_meters !== null ? Number(r.distance_meters) : null,
      pendingWorkload: Number(r.pending_workload ?? 0),
      remainingShiftMinutes:
        r.remaining_shift_minutes !== null ? Number(r.remaining_shift_minutes) : null,
    }));

    const best = selectBestCandidate(
      candidates,
      complaint.waste_category,
      complaint.priority
    );

    if (!best) {
      await recordAuditLog(client, {
        actorType: ActorType.SYSTEM,
        actorId: null,
        action: 'complaint.awaiting_collector_unit_capacity',
        entityType: 'complaint',
        entityId: complaintId,
        newData: {
          collectionAreaId: complaint.collection_area_id,
          zonalOfficeId: complaint.zonal_office_id,
          candidateCount: candidates.length,
          maxWorkload: MAX_PENDING_TASKS_PER_UNIT,
        },
      });
      await client.query('COMMIT');
      return {
        allocated: false,
        reason: 'No eligible Collector Unit currently available; preserved in pending queue',
      };
    }

    const priorityScore = computeComplaintPriorityScore(
      complaint.priority,
      complaint.created_at
    );
    const sla = computeSlaDeadlines(complaint.priority);

    const taskInsert = await client.query<{ id: string }>(
      `
        INSERT INTO collection_tasks (
          complaint_id, zonal_office_id, collector_unit_id,
          assigned_driver_id, assigned_vehicle_id,
          priority_score, estimated_duration_minutes,
          status, assigned_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'assigned', NOW())
        RETURNING id
      `,
      [
        complaintId,
        complaint.zonal_office_id,
        best.candidate.unitId,
        best.candidate.driverId,
        best.candidate.vehicleId,
        priorityScore,
        best.estimatedMinutes,
      ]
    );
    const taskId = taskInsert.rows[0].id;

    await client.query(
      `
        INSERT INTO task_assignments (task_id, collector_unit_id, driver_id, vehicle_id, assigned_by)
        VALUES ($1, $2, $3, $4, 'system')
      `,
      [taskId, best.candidate.unitId, best.candidate.driverId, best.candidate.vehicleId]
    );

    await client.query(
      `
        INSERT INTO task_status_history (task_id, status, changed_by_type, notes)
        VALUES ($1, 'assigned', 'system', $2)
      `,
      [taskId, `Auto-allocated to ${best.candidate.unitCode} (score ${best.score})`]
    );

    await client.query(
      `
        INSERT INTO task_sla (task_id, assignment_deadline, arrival_deadline, completion_deadline, assignment_met)
        VALUES ($1, $2, $3, $4, true)
      `,
      [taskId, sla.assignmentDeadline, sla.arrivalDeadline, sla.completionDeadline]
    );

    await client.query(
      `UPDATE complaints SET status = 'assigned', updated_at = NOW() WHERE id = $1`,
      [complaintId]
    );

    await client.query(
      `
        INSERT INTO notifications (recipient_type, recipient_id, title, body, type, data)
        VALUES ('driver', $1, $2, $3, 'task_assigned', $4::jsonb)
      `,
      [
        best.candidate.driverId,
        `New collection task: ${complaint.complaint_number}`,
        `Assigned to ${best.candidate.unitCode} (${complaint.priority} priority).`,
        JSON.stringify({
          taskId,
          complaintId,
          complaintNumber: complaint.complaint_number,
          collectorUnitId: best.candidate.unitId,
        }),
      ]
    );

    await recordAuditLog(client, {
      actorType: ActorType.SYSTEM,
      actorId: null,
      action: 'task.auto_allocated',
      entityType: 'collection_task',
      entityId: taskId,
      newData: {
        complaintId,
        collectorUnitId: best.candidate.unitId,
        unitCode: best.candidate.unitCode,
        driverId: best.candidate.driverId,
        score: best.score,
      },
    });

    await client.query('COMMIT');

    const io = getIO();
    if (io) {
      io.to(`user:${best.candidate.driverId}`).emit('task:assigned', {
        taskId,
        complaintId,
        complaintNumber: complaint.complaint_number,
        collectorUnitId: best.candidate.unitId,
      });
      io.to(`zone:${complaint.zonal_office_id}`).emit('task:allocated', {
        taskId,
        complaintId,
        collectorUnitId: best.candidate.unitId,
        unitCode: best.candidate.unitCode,
      });
    }

    return {
      allocated: true,
      taskId,
      collectorUnitId: best.candidate.unitId,
      unitCode: best.candidate.unitCode,
      driverId: best.candidate.driverId,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    logger.warn('Automatic task allocation deferred', {
      complaintId,
      error: err instanceof Error ? err.message : String(err),
    });
    return {
      allocated: false,
      reason: err instanceof Error ? err.message : 'Allocation failed',
    };
  } finally {
    client.release();
  }
}

/**
 * Retries automatic allocation for pending complaints in a Collector Unit's authorized areas
 * when the unit becomes available (e.g., on duty start or task completion).
 */
export async function allocatePendingComplaintsForUnit(unitId: string): Promise<number> {
  const client = await getClient();
  let pendingIds: string[] = [];

  try {
    const res = await client.query<{ id: string }>(
      `
        SELECT c.id
        FROM complaints c
        JOIN collector_unit_area_assignments cua
          ON cua.collection_area_id = c.collection_area_id
          AND cua.collector_unit_id = $1
          AND cua.unassigned_at IS NULL
        WHERE c.status IN ('submitted', 'reopened')
          AND NOT EXISTS (
            SELECT 1 FROM collection_tasks ct
            WHERE ct.complaint_id = c.id AND ct.status IN ('pending', 'assigned', 'en_route', 'arrived', 'in_progress')
          )
        ORDER BY
          CASE c.priority
            WHEN 'urgent' THEN 0
            WHEN 'high' THEN 1
            WHEN 'medium' THEN 2
            ELSE 3
          END ASC,
          c.created_at ASC
        LIMIT 3
      `,
      [unitId]
    );
    pendingIds = res.rows.map((r) => r.id);
  } finally {
    client.release();
  }

  let allocatedCount = 0;
  for (const id of pendingIds) {
    const result = await tryAllocateComplaint(id);
    if (result.allocated) {
      allocatedCount += 1;
    }
  }
  return allocatedCount;
}
