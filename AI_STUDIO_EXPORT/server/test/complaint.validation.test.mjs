import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateComplaintPayload,
  validateImageFile,
  hasSupportedImageSignature,
  isDecodableImage,
} from '../dist/modules/complaints/complaint.validation.js';
import { getAllocationState } from '../dist/modules/complaints/complaint.allocation.js';

test('accepts a valid complaint payload', () => {
  const result = validateComplaintPayload({
    latitude: '12.9716',
    longitude: '77.5946',
    wasteCategory: 'mixed',
    description: 'Waste beside the public bin',
  });

  assert.deepEqual(result, {
    latitude: 12.9716,
    longitude: 77.5946,
    wasteCategory: 'mixed',
    description: 'Waste beside the public bin',
  });
});

test('rejects invalid complaint coordinates', () => {
  assert.throws(
    () =>
      validateComplaintPayload({
        latitude: '91',
        longitude: '77.5946',
        wasteCategory: 'mixed',
      }),
    /Latitude must be between -90 and 90/
  );
});

test('rejects unknown waste categories', () => {
  assert.throws(
    () =>
      validateComplaintPayload({
        latitude: '12.9716',
        longitude: '77.5946',
        wasteCategory: 'chemical',
      }),
    /Invalid waste category/
  );
});

test('rejects descriptions longer than 500 characters', () => {
  assert.throws(
    () =>
      validateComplaintPayload({
        latitude: '12.9716',
        longitude: '77.5946',
        wasteCategory: 'mixed',
        description: 'x'.repeat(501),
      }),
    /Description must be 500 characters or fewer/
  );
});

test('accepts a supported image inside the size limit', () => {
  assert.doesNotThrow(() =>
    validateImageFile({
      mimetype: 'image/jpeg',
      size: 1024,
      originalname: 'waste.jpg',
    })
  );
});

test('rejects unsupported photo MIME types and oversized photos', () => {
  assert.throws(
    () =>
      validateImageFile({
        mimetype: 'application/pdf',
        size: 1024,
        originalname: 'waste.pdf',
      }),
    /JPEG, PNG, or WebP/
  );
  assert.throws(
    () =>
      validateImageFile({
        mimetype: 'image/png',
        size: 11 * 1024 * 1024,
        originalname: 'waste.png',
      })
  );
});

test('recognizes JPEG, PNG, and WebP file signatures', () => {
  assert.equal(hasSupportedImageSignature(Buffer.from([0xff, 0xd8, 0xff])), true);
  assert.equal(
    hasSupportedImageSignature(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    ),
    true
  );
  assert.equal(
    hasSupportedImageSignature(
      Buffer.from([0x52, 0x49, 0x46, 0x46, 0x01, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])
    ),
    true
  );
  assert.equal(hasSupportedImageSignature(Buffer.from('not an image')), false);
});

test('rejects corrupt image bytes that only imitate an image signature', async () => {
  const validPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLq5wAAAABJRU5ErkJggg==',
    'base64'
  );
  assert.equal(await isDecodableImage(validPng), true);
  assert.equal(await isDecodableImage(Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x00])), false);
});

test('marks reports outside configured areas for geographic allocation review', () => {
  assert.deepEqual(getAllocationState(null), {
    collectionAreaId: null,
    zonalOfficeId: null,
    requiresGeographicAllocation: true,
  });
  assert.deepEqual(
    getAllocationState({ collectionAreaId: 'area-1', zonalOfficeId: 'zone-1' }),
    {
      collectionAreaId: 'area-1',
      zonalOfficeId: 'zone-1',
      requiresGeographicAllocation: false,
    }
  );
});
