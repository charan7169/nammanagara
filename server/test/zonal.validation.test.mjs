import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adjudicateDisputeSchema,
  collectionAreaPayloadSchema,
  createCollectorUnitSchema,
  normalizeRingCoordinates,
  replaceDriverSchema,
} from '../dist/modules/zonal/zonal.validation.js';
import { requireZonalOffice } from '../dist/middleware/auth.js';
import { UserRole } from '../dist/types/index.js';

test('normalizes and auto-closes polygon ring coordinates', () => {
  const ring = normalizeRingCoordinates([
    [77.59, 12.97],
    [77.6, 12.97],
    [77.6, 12.98],
  ]);

  assert.equal(ring.length, 4);
  assert.deepEqual(ring[0], ring[3]);
});

test('validates collection area payload and rejects malformed codes', () => {
  const valid = collectionAreaPayloadSchema.parse({
    name: 'Indiranagar Ward 80',
    code: 'IND-80',
    wardNumber: '80',
    coordinates: [
      { lat: 12.97, lng: 77.63 },
      { lat: 12.97, lng: 77.65 },
      { lat: 12.99, lng: 77.64 },
    ],
  });
  assert.equal(valid.code, 'IND-80');

  assert.throws(() =>
    collectionAreaPayloadSchema.parse({
      name: 'Bad Area',
      code: 'BAD CODE!',
      coordinates: [
        [77.6, 12.9],
        [77.61, 12.9],
        [77.61, 12.91],
      ],
    })
  );
});

test('enforces single driver and single vehicle selection/registration on Collector Unit creation', () => {
  const areaId = '11111111-1111-4111-8111-111111111111';
  const driverId = '22222222-2222-4222-8222-222222222222';
  const vehicleId = '33333333-3333-4333-8333-333333333333';

  const valid = createCollectorUnitSchema.parse({
    unitCode: 'UNIT-01',
    name: 'Jayanagar Alpha Unit',
    driverId,
    vehicleId,
    areaIds: [areaId],
  });
  assert.equal(valid.unitCode, 'UNIT-01');

  assert.throws(() =>
    createCollectorUnitSchema.parse({
      unitCode: 'UNIT-02',
      name: 'Invalid Both Driver',
      driverId,
      newDriver: {
        name: 'Ravi',
        phone: '9876543210',
        email: 'ravi@example.com',
        licenseNumber: 'KA01-2024',
        password: 'password123',
      },
      vehicleId,
      areaIds: [areaId],
    })
  );
});

test('validates replaceDriverSchema and adjudicateDisputeSchema', () => {
  assert.throws(() =>
    replaceDriverSchema.parse({
      driverId: '22222222-2222-4222-8222-222222222222',
      reason: 'ok', // too short (< 3)
    })
  );

  const dispute = adjudicateDisputeSchema.parse({
    decision: 'reopen',
    officerNotes: 'After-collection photo shows residual waste on the corner.',
  });
  assert.equal(dispute.decision, 'reopen');
});

test('requireZonalOffice enforces strict zonal office RBAC and zone binding', () => {
  const runGuard = (user) =>
    new Promise((resolve) => {
      const req = { user };
      requireZonalOffice(req, {}, (err) => resolve(err ?? null));
    });

  return Promise.all([
    runGuard(undefined).then((err) => assert.equal(err.statusCode, 401)),
    runGuard({ userId: 'u1', role: UserRole.CITIZEN }).then((err) => assert.equal(err.statusCode, 403)),
    runGuard({ userId: 'u2', role: UserRole.DRIVER, zonalOfficeId: 'z1' }).then((err) =>
      assert.equal(err.statusCode, 403)
    ),
    runGuard({ userId: 'u3', role: UserRole.SUPER_ADMIN }).then((err) =>
      assert.equal(err.statusCode, 403)
    ),
    runGuard({ userId: 'u4', role: UserRole.MANAGER }).then((err) =>
      assert.equal(err.statusCode, 403)
    ),
    runGuard({ userId: 'u5', role: UserRole.MANAGER, zonalOfficeId: 'z1' }).then((err) =>
      assert.equal(err, null)
    ),
  ]);
});
