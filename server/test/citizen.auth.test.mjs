import test from 'node:test';
import assert from 'node:assert/strict';

import {
  citizenRegisterSchema,
  citizenLoginSchema,
} from '../dist/routes/auth.routes.js';
import { hashPassword, verifyPassword } from '../dist/services/auth.service.js';

test('citizenRegisterSchema accepts valid registration payload and rejects short password', () => {
  const valid = citizenRegisterSchema.safeParse({
    name: 'Ananya Rao',
    email: 'ananya@example.com',
    password: 'StrongPassword1!',
    phone: '+919876543210',
  });
  assert.equal(valid.success, true);

  const shortPass = citizenRegisterSchema.safeParse({
    name: 'Ananya Rao',
    email: 'ananya@example.com',
    password: '123',
  });
  assert.equal(shortPass.success, false);
});

test('citizenLoginSchema validates email and non-empty password', () => {
  const valid = citizenLoginSchema.safeParse({
    email: 'ananya@example.com',
    password: 'StrongPassword1!',
  });
  assert.equal(valid.success, true);

  const badEmail = citizenLoginSchema.safeParse({
    email: 'not-an-email',
    password: 'StrongPassword1!',
  });
  assert.equal(badEmail.success, false);
});

test('Argon2id hashPassword and verifyPassword work for citizen passwords', async () => {
  const hash = await hashPassword('CitizenPass#2026');
  assert.ok(hash.startsWith('$argon2id$'));
  assert.equal(await verifyPassword(hash, 'CitizenPass#2026'), true);
  assert.equal(await verifyPassword(hash, 'WrongPassword'), false);
});
