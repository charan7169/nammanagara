import assert from 'node:assert/strict';
import test from 'node:test';
import { validateDisputePayload } from '../dist/modules/complaints/complaint.validation.js';

test('accepts valid citizen dispute reason and rejects empty/short reasons', () => {
  const valid = validateDisputePayload({
    reason: 'Garbage pile is still on the sidewalk corner.',
  });
  assert.equal(valid.reason, 'Garbage pile is still on the sidewalk corner.');

  assert.throws(() => validateDisputePayload({ reason: 'No' }));
  assert.throws(() => validateDisputePayload({ reason: 'x'.repeat(501) }));
});
