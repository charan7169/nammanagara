import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {
  computeImageHashes,
  evaluateComparisonDecision,
  evaluateVisionDecision,
} from '../dist/utils/trashVision.js';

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

test('computeImageHashes produces stable SHA-256 and perceptual dHash across re-compression', async () => {
  const imgA = await sharp({
    create: { width: 120, height: 90, channels: 3, background: { r: 40, g: 120, b: 200 } },
  })
    .jpeg({ quality: 90 })
    .toBuffer();

  const imgARecompressed = await sharp(imgA).jpeg({ quality: 65 }).toBuffer();

  const hashA = await computeImageHashes(imgA);
  const hashA2 = await computeImageHashes(imgARecompressed);

  assert.equal(hashA.imageHash.length, 64);
  assert.equal(hashA.perceptualHash.length, 16);
  assert.notEqual(hashA.imageHash, hashA2.imageHash);
  assert.equal(hashA.perceptualHash, hashA2.perceptualHash);
});

test('evaluateComparisonDecision rejects mismatched surroundings or uncleaned trash', () => {
  const mismatch = evaluateComparisonDecision({
    surroundingsMatch: false,
    trashPresent: false,
    confidence: 0.9,
    reason: 'Background street and wall do not match the complaint photo',
  });
  assert.equal(mismatch.approved, false);
  assert.match(mismatch.reason, /do not match/i);

  const dirty = evaluateComparisonDecision({
    surroundingsMatch: true,
    trashPresent: true,
    confidence: 0.9,
    reason: 'Garbage pile is still visible',
  });
  assert.equal(dirty.approved, false);

  const clean = evaluateComparisonDecision({
    surroundingsMatch: true,
    trashPresent: false,
    confidence: 0.92,
    reason: 'Same street corner and waste is cleared',
  });
  assert.equal(clean.approved, true);
});
