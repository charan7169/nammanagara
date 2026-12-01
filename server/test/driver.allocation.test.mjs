import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertValidTaskTransition,
  locationUpdateSchema,
  startDutySchema,
  taskTransitionSchema,
} from '../dist/modules/driver/driver.validation.js';
import {
  computeSlaDeadlines,
  computeTimeAttackTarget,
  MAX_PENDING_TASKS_PER_UNIT,
  MAX_TASK_DURATION_MINUTES,
  selectBestCandidate,
  selectRankedCandidates,
} from '../dist/modules/allocation/allocation.scoring.js';
import { TaskStatus, VehicleType, WasteCategory } from '../dist/types/index.js';

test('validates driver GPS location coordinates and bounds', () => {
  const valid = locationUpdateSchema.parse({
    latitude: 12.9716,
    longitude: 77.5946,
    accuracy: 8.5,
  });
  assert.equal(valid.latitude, 12.9716);

  assert.throws(() =>
    locationUpdateSchema.parse({ latitude: 95, longitude: 77.59 })
  );
  assert.throws(() =>
    startDutySchema.parse({ latitude: 12.97 }) // missing longitude
  );
});

test('enforces strict task status state machine transitions', () => {
  assert.doesNotThrow(() =>
    assertValidTaskTransition(TaskStatus.ASSIGNED, TaskStatus.EN_ROUTE)
  );
  assert.doesNotThrow(() =>
    assertValidTaskTransition(TaskStatus.EN_ROUTE, TaskStatus.ARRIVED)
  );
  assert.doesNotThrow(() =>
    assertValidTaskTransition(TaskStatus.ARRIVED, TaskStatus.IN_PROGRESS)
  );
  assert.doesNotThrow(() =>
    assertValidTaskTransition(TaskStatus.IN_PROGRESS, TaskStatus.COMPLETED)
  );

  // Invalid skips or regressions
  assert.throws(
    () => assertValidTaskTransition(TaskStatus.ASSIGNED, TaskStatus.COMPLETED),
    /Invalid task status transition/
  );
  assert.throws(
    () => assertValidTaskTransition(TaskStatus.COMPLETED, TaskStatus.IN_PROGRESS),
    /Invalid task status transition/
  );
  assert.throws(() =>
    taskTransitionSchema.parse({ status: TaskStatus.COMPLETED })
  );
});

test('allocation engine selects closest available unit and excludes over-capacity or short-shift units', () => {
  const best = selectBestCandidate(
    [
      {
        unitId: 'u-full',
        unitCode: 'CU-FULL',
        driverId: 'd1',
        vehicleId: 'v1',
        vehicleType: VehicleType.COMPACTOR,
        capacityKg: 5000,
        distanceMeters: 200,
        pendingWorkload: MAX_PENDING_TASKS_PER_UNIT,
        remainingShiftMinutes: 180,
      },
      {
        unitId: 'u-ending',
        unitCode: 'CU-END',
        driverId: 'd2',
        vehicleId: 'v2',
        vehicleType: VehicleType.AUTO,
        capacityKg: 500,
        distanceMeters: 100,
        pendingWorkload: 0,
        remainingShiftMinutes: 10,
      },
      {
        unitId: 'u-far',
        unitCode: 'CU-FAR',
        driverId: 'd3',
        vehicleId: 'v3',
        vehicleType: VehicleType.AUTO,
        capacityKg: 500,
        distanceMeters: 4500,
        pendingWorkload: 2,
        remainingShiftMinutes: 120,
      },
      {
        unitId: 'u-best',
        unitCode: 'CU-BEST',
        driverId: 'd4',
        vehicleId: 'v4',
        vehicleType: VehicleType.TIPPER,
        capacityKg: 2500,
        distanceMeters: 600,
        pendingWorkload: 0,
        remainingShiftMinutes: 180,
      },
    ],
    WasteCategory.BULK,
    'high'
  );

  assert.ok(best);
  assert.equal(best.candidate.unitId, 'u-best');
});

test('computes realistic SLA deadlines by priority', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  const urgent = computeSlaDeadlines('urgent', now);
  const low = computeSlaDeadlines('low', now);
  assert.ok(urgent.completionDeadline.getTime() < low.completionDeadline.getTime());
});

test('selectRankedCandidates strictly prioritizes lower pendingWorkload over closer distance', () => {
  const ranked = selectRankedCandidates(
    [
      {
        unitId: 'u-busy-close',
        unitCode: 'CU-BUSY',
        driverId: 'd1',
        vehicleId: 'v1',
        vehicleType: VehicleType.TIPPER,
        capacityKg: 2500,
        distanceMeters: 100,
        pendingWorkload: 2,
        remainingShiftMinutes: 180,
      },
      {
        unitId: 'u-idle-far',
        unitCode: 'CU-IDLE',
        driverId: 'd2',
        vehicleId: 'v2',
        vehicleType: VehicleType.TIPPER,
        capacityKg: 2500,
        distanceMeters: 4000,
        pendingWorkload: 0,
        remainingShiftMinutes: 180,
      },
    ],
    WasteCategory.MIXED,
    'medium'
  );

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].candidate.unitId, 'u-idle-far');
  assert.equal(ranked[1].candidate.unitId, 'u-busy-close');
});

test('computeTimeAttackTarget caps task duration at 12 hours (720 min) when collaborators are assigned', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  // Hazardous waste has a 24h-48h window (> 720 min)
  const single = computeTimeAttackTarget(WasteCategory.HAZARDOUS, 'low', 5000, now, now, 1);
  assert.ok(single.targetMinutes > MAX_TASK_DURATION_MINUTES);
  assert.equal(single.requiresCollaboration, true);

  const collab = computeTimeAttackTarget(WasteCategory.HAZARDOUS, 'low', 5000, now, now, 4);
  assert.ok(collab.targetMinutes <= MAX_TASK_DURATION_MINUTES);
  assert.equal(collab.collaboratorCount, 4);
  assert.equal(collab.requiresCollaboration, true);
});
