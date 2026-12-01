import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collectionAreaPayloadSchema,
  createCollectorUnitSchema,
} from '../dist/modules/zonal/zonal.validation.js';
import { createZonalOfficeSchema } from '../dist/modules/admin/admin.validation.js';
import { computeTimeAttackTarget } from '../dist/modules/allocation/allocation.scoring.js';
import { WasteCategory } from '../dist/types/index.js';

test('createCollectorUnitSchema accepts omitted areaIds and collectionAreaIds alias', () => {
  const driverId = '22222222-2222-4222-8222-222222222222';
  const vehicleId = '33333333-3333-4333-8333-333333333333';
  const areaId = '11111111-1111-4111-8111-111111111111';

  const omitted = createCollectorUnitSchema.parse({
    unitCode: 'CU-AUTO-01',
    name: 'Auto Area Unit',
    driverId,
    vehicleId,
  });
  assert.deepEqual(omitted.areaIds, []);

  const aliased = createCollectorUnitSchema.parse({
    unitCode: 'CU-ALIAS-01',
    name: 'Aliased Area Unit',
    driverId,
    vehicleId,
    collectionAreaIds: [areaId],
  });
  assert.deepEqual(aliased.areaIds, [areaId]);
});

test('zonal sub-areas and admin zones accept center lat/lng geo-tagging', () => {
  const subArea = collectionAreaPayloadSchema.parse({
    name: 'Virgo Nagar Sub-Area',
    code: 'EP-SUB-02',
    latitude: 13.0504,
    longitude: 77.7176,
    radiusMeters: 1200,
  });
  assert.ok(Array.isArray(subArea.coordinates) && subArea.coordinates.length >= 4);

  const zone = createZonalOfficeSchema.parse({
    name: 'Whitefield Zone',
    code: 'BLR-WF-01',
    address: 'ITPL Main Road, Whitefield, Bengaluru',
    latitude: 12.9698,
    longitude: 77.75,
  });
  assert.ok(Array.isArray(zone.coordinates) && zone.coordinates.length >= 4);
});

test('computeTimeAttackTarget calculates 1h small, 5h medium, and 24-48h hazardous windows', () => {
  const start = new Date('2026-12-01T10:00:00Z');
  const small = computeTimeAttackTarget(WasteCategory.DRY, 'low', 0, start, start);
  const medium = computeTimeAttackTarget(WasteCategory.MIXED, 'medium', 0, start, start);
  const heavy = computeTimeAttackTarget(WasteCategory.CONSTRUCTION, 'high', 0, start, start);
  const hazardous = computeTimeAttackTarget(WasteCategory.HAZARDOUS, 'urgent', 0, start, start);

  assert.equal(small.tier, 'small');
  assert.equal(small.targetMinutes, 60);
  assert.equal(medium.tier, 'medium');
  assert.equal(medium.targetMinutes, 300);
  assert.equal(heavy.tier, 'heavy_hazardous');
  assert.equal(heavy.targetMinutes, 1440);
  assert.equal(hazardous.targetMinutes, 2880);
});
