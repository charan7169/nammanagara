import { getClient } from '../../config/database';
import { getIO } from '../../config/socket';
import { ActorType, VehicleType } from '../../types';
import { recordAuditLog } from '../../utils/audit';
import { logger } from '../../utils/logger';
import {
  type AllocationCandidate,
  computeComplaintPriorityScore,
  computeSlaDeadlines,
  computeTimeAttackTarget,
  MAX_PENDING_TASKS_PER_UNIT,
  MAX_TASK_DURATION_MINUTES,
  selectRankedCandidates,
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

    if (!complaint.zonal_office_id) {
      await client.query('ROLLBACK');
      return { allocated: false, reason: 'Complaint has no zonal office assigned' };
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
                ST_Centroid(ca.boundary::geometry)::geography,
                ST_Centroid(zo.jurisdiction_polygon::geometry)::geography
              )
            )
            FROM complaints c
            LEFT JOIN collection_areas ca ON ca.id = c.collection_area_id
            LEFT JOIN zonal_offices zo ON zo.id = c.zonal_office_id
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
        WHERE cu.zonal_office_id = $3
          AND cu.is_active = true
          AND cu.is_available = true
          AND cu.duty_status <> 'off_duty'
          AND (
            (
              $2::uuid IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM collector_unit_area_assignments cua
                WHERE cua.collector_unit_id = cu.id
                  AND cua.collection_area_id = $2
                  AND cua.unassigned_at IS NULL
              )
            )
            OR NOT EXISTS (
              SELECT 1 FROM collector_unit_area_assignments cua_any
              WHERE cua_any.collector_unit_id = cu.id
                AND cua_any.unassigned_at IS NULL
            )
          )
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

    const ranked = selectRankedCandidates(
      candidates,
      complaint.waste_category,
      complaint.priority
    );
    const best = ranked[0] ?? null;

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

    const rawTarget = computeTimeAttackTarget(
      complaint.waste_category,
      complaint.priority,
      best.candidate.distanceMeters,
      new Date()
    );
    const neededUnits =
      rawTarget.targetMinutes > MAX_TASK_DURATION_MINUTES
        ? Math.min(
            ranked.length,
            Math.ceil(rawTarget.targetMinutes / MAX_TASK_DURATION_MINUTES)
          )
        : 1;
    const assignedUnits = ranked.slice(0, neededUnits);

    for (const unit of assignedUnits) {
      await client.query(
        `
          INSERT INTO task_assignments (task_id, collector_unit_id, driver_id, vehicle_id, assigned_by)
          VALUES ($1, $2, $3, $4, 'system')
        `,
        [taskId, unit.candidate.unitId, unit.candidate.driverId, unit.candidate.vehicleId]
      );
    }

    await client.query(
      `
        INSERT INTO task_status_history (task_id, status, changed_by_type, notes)
        VALUES ($1, 'assigned', 'system', $2)
      `,
      [
        taskId,
        assignedUnits.length > 1
          ? `Auto-allocated to ${assignedUnits.map((u) => u.candidate.unitCode).join(' + ')} (collab for >12h task, score ${best.score})`
          : `Auto-allocated to ${best.candidate.unitCode} (score ${best.score})`,
      ]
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

    for (const unit of assignedUnits) {
      await client.query(
        `
          INSERT INTO notifications (recipient_type, recipient_id, title, body, type, data)
          VALUES ('driver', $1, $2, $3, 'task_assigned', $4::jsonb)
        `,
        [
          unit.candidate.driverId,
          assignedUnits.length > 1
            ? `Collab task (${assignedUnits.length} units): ${complaint.complaint_number}`
            : `New collection task: ${complaint.complaint_number}`,
          `Assigned to ${unit.candidate.unitCode} (${complaint.priority} priority).`,
          JSON.stringify({
            taskId,
            complaintId,
            complaintNumber: complaint.complaint_number,
            collectorUnitId: unit.candidate.unitId,
          }),
        ]
      );
    }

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
        collaborators: assignedUnits.map((u) => u.candidate.unitCode),
        score: best.score,
      },
    });

    await client.query('COMMIT');

    const io = getIO();
    if (io) {
      for (const unit of assignedUnits) {
        io.to(`user:${unit.candidate.driverId}`).emit('task:assigned', {
          taskId,
          complaintId,
          complaintNumber: complaint.complaint_number,
          collectorUnitId: unit.candidate.unitId,
        });
      }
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
        JOIN collector_units cu ON cu.id = $1 AND cu.zonal_office_id = c.zonal_office_id
        WHERE c.status IN ('submitted', 'reopened')
          AND c.zonal_office_id IS NOT NULL
          AND (
            (
              c.collection_area_id IS NOT NULL
              AND EXISTS (
                SELECT 1 FROM collector_unit_area_assignments cua
                WHERE cua.collector_unit_id = $1
                  AND cua.collection_area_id = c.collection_area_id
                  AND cua.unassigned_at IS NULL
              )
            )
            OR NOT EXISTS (
              SELECT 1 FROM collector_unit_area_assignments cua_any
              WHERE cua_any.collector_unit_id = $1
                AND cua_any.unassigned_at IS NULL
            )
          )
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

  const rebalancedCount = await rebalanceWorkloadForUnit(unitId);
  return allocatedCount + rebalancedCount;
}

/**
 * Dynamically rebalances queued unstarted ('assigned') tasks from overloaded
 * Collector Units in the same Zonal Office to a newly available / lower-load unit
 * so all active drivers share the workload equally without interrupting ongoing tasks.
 */
export async function rebalanceWorkloadForUnit(targetUnitId: string): Promise<number> {
  const client = await getClient();
  let rebalanced = 0;
  const socketEvents: Array<{
    taskId: string;
    complaintId: string;
    complaintNumber: string;
    zonalOfficeId: string;
    newDriverId: string;
    previousDriverId: string | null;
  }> = [];

  try {
    await client.query('BEGIN');

    const unitRes = await client.query<{
      id: string;
      unit_code: string;
      zonal_office_id: string;
      current_driver_id: string | null;
      current_vehicle_id: string | null;
      duty_status: string;
      is_available: boolean;
      is_active: boolean;
    }>(
      `
        SELECT id, unit_code, zonal_office_id, current_driver_id, current_vehicle_id,
               duty_status::text AS duty_status, is_available, is_active
        FROM collector_units
        WHERE id = $1
        FOR UPDATE
      `,
      [targetUnitId]
    );

    const targetUnit = unitRes.rows[0];
    if (
      !targetUnit ||
      !targetUnit.is_active ||
      !targetUnit.is_available ||
      targetUnit.duty_status === 'off_duty' ||
      !targetUnit.current_driver_id ||
      !targetUnit.current_vehicle_id
    ) {
      await client.query('ROLLBACK');
      return 0;
    }

    const myLoadRes = await client.query<{ cnt: string }>(
      `
        SELECT COUNT(*)::text AS cnt
        FROM collection_tasks
        WHERE collector_unit_id = $1
          AND status IN ('assigned', 'en_route', 'arrived', 'in_progress')
      `,
      [targetUnit.id]
    );
    let myWorkload = Number(myLoadRes.rows[0]?.cnt ?? 0);

    // Cap iterations to MAX_PENDING_TASKS_PER_UNIT so one unit never takes more than allowed
    while (myWorkload < MAX_PENDING_TASKS_PER_UNIT) {
      // Find the highest-workload other unit in the same zone that has a queued ('assigned') task
      // this target unit is authorized to serve
      const donorRes = await client.query<{
        task_id: string;
        complaint_id: string;
        complaint_number: string;
        donor_unit_id: string;
        donor_unit_code: string;
        donor_driver_id: string | null;
        donor_workload: string;
      }>(
        `
          WITH unit_loads AS (
            SELECT
              cu.id AS unit_id,
              cu.unit_code,
              COUNT(ct.id) FILTER (
                WHERE ct.status IN ('assigned', 'en_route', 'arrived', 'in_progress')
              ) AS total_load
            FROM collector_units cu
            LEFT JOIN collection_tasks ct ON ct.collector_unit_id = cu.id
            WHERE cu.zonal_office_id = $1
              AND cu.is_active = true
            GROUP BY cu.id, cu.unit_code
          )
          SELECT
            ct.id AS task_id,
            ct.complaint_id,
            c.complaint_number,
            ct.collector_unit_id AS donor_unit_id,
            ul.unit_code AS donor_unit_code,
            ct.assigned_driver_id AS donor_driver_id,
            ul.total_load::text AS donor_workload
          FROM collection_tasks ct
          JOIN complaints c ON c.id = ct.complaint_id
          JOIN unit_loads ul ON ul.unit_id = ct.collector_unit_id
          WHERE ct.zonal_office_id = $1
            AND ct.collector_unit_id <> $2
            AND ct.status = 'assigned'
            AND ul.total_load > $3 + 1
            AND (
              (
                c.collection_area_id IS NOT NULL
                AND EXISTS (
                  SELECT 1 FROM collector_unit_area_assignments cua
                  WHERE cua.collector_unit_id = $2
                    AND cua.collection_area_id = c.collection_area_id
                    AND cua.unassigned_at IS NULL
                )
              )
              OR NOT EXISTS (
                SELECT 1 FROM collector_unit_area_assignments cua_any
                WHERE cua_any.collector_unit_id = $2
                  AND cua_any.unassigned_at IS NULL
              )
            )
          ORDER BY ul.total_load DESC, ct.priority_score ASC, ct.created_at DESC
          LIMIT 1
          FOR UPDATE OF ct SKIP LOCKED
        `,
        [targetUnit.zonal_office_id, targetUnit.id, myWorkload]
      );

      const candidate = donorRes.rows[0];
      if (!candidate) {
        break;
      }

      await client.query(
        `
          UPDATE collection_tasks
          SET collector_unit_id = $1,
              assigned_driver_id = $2,
              assigned_vehicle_id = $3,
              assigned_at = NOW(),
              updated_at = NOW()
          WHERE id = $4
        `,
        [
          targetUnit.id,
          targetUnit.current_driver_id,
          targetUnit.current_vehicle_id,
          candidate.task_id,
        ]
      );

      await client.query(
        `
          UPDATE task_assignments
          SET unassigned_at = NOW(), unassignment_reason = $2
          WHERE task_id = $1 AND unassigned_at IS NULL
        `,
        [
          candidate.task_id,
          `Rebalanced from ${candidate.donor_unit_code} to ${targetUnit.unit_code}`,
        ]
      );

      await client.query(
        `
          INSERT INTO task_assignments (task_id, collector_unit_id, driver_id, vehicle_id, assigned_by)
          VALUES ($1, $2, $3, $4, 'system')
        `,
        [
          candidate.task_id,
          targetUnit.id,
          targetUnit.current_driver_id,
          targetUnit.current_vehicle_id,
        ]
      );

      await client.query(
        `
          INSERT INTO task_status_history (task_id, status, changed_by_type, notes)
          VALUES ($1, 'assigned', 'system', $2)
        `,
        [
          candidate.task_id,
          `Rebalanced from ${candidate.donor_unit_code} to ${targetUnit.unit_code} for equal workload distribution`,
        ]
      );

      await client.query(
        `
          INSERT INTO notifications (recipient_type, recipient_id, title, body, type, data)
          VALUES ('driver', $1, $2, $3, 'task_assigned', $4::jsonb)
        `,
        [
          targetUnit.current_driver_id,
          `Rebalanced task: ${candidate.complaint_number}`,
          `Assigned to ${targetUnit.unit_code} to balance zone workload.`,
          JSON.stringify({
            taskId: candidate.task_id,
            complaintId: candidate.complaint_id,
            complaintNumber: candidate.complaint_number,
            collectorUnitId: targetUnit.id,
          }),
        ]
      );

      await recordAuditLog(client, {
        actorType: ActorType.SYSTEM,
        actorId: null,
        action: 'task.rebalanced',
        entityType: 'collection_task',
        entityId: candidate.task_id,
        oldData: {
          collectorUnitId: candidate.donor_unit_id,
          driverId: candidate.donor_driver_id,
        },
        newData: {
          collectorUnitId: targetUnit.id,
          unitCode: targetUnit.unit_code,
          driverId: targetUnit.current_driver_id,
        },
      });

      socketEvents.push({
        taskId: candidate.task_id,
        complaintId: candidate.complaint_id,
        complaintNumber: candidate.complaint_number,
        zonalOfficeId: targetUnit.zonal_office_id,
        newDriverId: targetUnit.current_driver_id,
        previousDriverId: candidate.donor_driver_id,
      });

      myWorkload += 1;
      rebalanced += 1;
    }

    await client.query('COMMIT');

    const io = getIO();
    if (io) {
      for (const ev of socketEvents) {
        io.to(`user:${ev.newDriverId}`).emit('task:assigned', {
          taskId: ev.taskId,
          complaintId: ev.complaintId,
          complaintNumber: ev.complaintNumber,
          collectorUnitId: targetUnit.id,
        });
        if (ev.previousDriverId) {
          io.to(`user:${ev.previousDriverId}`).emit('task:rebalanced', {
            taskId: ev.taskId,
            complaintId: ev.complaintId,
          });
        }
        io.to(`zone:${ev.zonalOfficeId}`).emit('task:allocated', {
          taskId: ev.taskId,
          complaintId: ev.complaintId,
          collectorUnitId: targetUnit.id,
        });
      }
    }

    return rebalanced;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    logger.warn('Workload rebalancing skipped', {
      targetUnitId,
      error: err instanceof Error ? err.message : String(err),
    });
    return 0;
  } finally {
    client.release();
  }
}
