import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateVisionDecision } from '../dist/utils/trashVision.js';

test('citizen complaint photo gate rejects photos with no trash', () => {
  const rejected = evaluateVisionDecision('trash_present', {
    trashPresent: false,
    confidence: 0.92,
    reason: 'Clean empty pavement with no garbage visible',
  });
  assert.equal(rejected.approved, false);
  assert.match(rejected.reason, /no garbage/i);

  const approved = evaluateVisionDecision('trash_present', {
    trashPresent: true,
    confidence: 0.88,
    reason: 'Overflowing plastic waste pile detected',
  });
  assert.equal(approved.approved, true);
});

test('driver completion photo gate rejects photos where trash is still present', () => {
  const rejected = evaluateVisionDecision('area_clean', {
    trashPresent: true,
    confidence: 0.9,
    reason: 'Uncollected garbage bags are still visible on the roadside',
  });
  assert.equal(rejected.approved, false);
  assert.match(rejected.reason, /still visible/i);

  const approved = evaluateVisionDecision('area_clean', {
    trashPresent: false,
    confidence: 0.95,
    reason: 'Area is clean and cleared of waste',
  });
  assert.equal(approved.approved, true);
});
