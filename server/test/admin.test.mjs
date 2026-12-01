import assert from 'node:assert/strict';
import test from 'node:test';
import { requireRole } from '../dist/middleware/auth.js';
import {
  adminComplaintInterventionSchema,
  auditLogQuerySchema,
  createZonalOfficeSchema,
  updateOfficeUserRoleSchema,
  userListQuerySchema,
} from '../dist/modules/admin/admin.validation.js';
import { UserRole } from '../dist/types/index.js';

test('requireRole(SUPER_ADMIN) rejects citizens, drivers, and zonal office staff', async () => {
  const guard = requireRole(UserRole.SUPER_ADMIN);
  const run = (user) =>
    new Promise((resolve) => {
      guard({ user }, {}, (err) => resolve(err ?? null));
    });

  assert.equal((await run(undefined)).statusCode, 401);
  assert.equal((await run({ userId: 'c1', role: UserRole.CITIZEN })).statusCode, 403);
  assert.equal((await run({ userId: 'd1', role: UserRole.DRIVER, zonalOfficeId: 'z1' })).statusCode, 403);
  assert.equal((await run({ userId: 'm1', role: UserRole.MANAGER, zonalOfficeId: 'z1' })).statusCode, 403);
  assert.equal((await run({ userId: 'o1', role: UserRole.OPERATOR, zonalOfficeId: 'z1' })).statusCode, 403);
  assert.equal(await run({ userId: 'a1', role: UserRole.SUPER_ADMIN }), null);
});

test('validates zonal office creation, user filtering, role changes, and intervention reasons', () => {
  const zone = createZonalOfficeSchema.parse({
    name: 'East Zone',
    code: 'BLR-EAST',
    address: 'Indiranagar 100ft Rd',
    initialManager: {
      name: 'Zone Lead',
      email: 'east@namma.local',
      password: 'password123',
    },
  });
  assert.equal(zone.code, 'BLR-EAST');

  const userQuery = userListQuerySchema.parse({
    role: 'manager',
    isActive: 'true',
    page: '2',
    limit: '10',
  });
  assert.equal(userQuery.isActive, true);
  assert.equal(userQuery.page, 2);

  assert.throws(() =>
    adminComplaintInterventionSchema.parse({
      action: 'escalate_urgent',
      reason: 'short',
    })
  );

  assert.throws(() =>
    updateOfficeUserRoleSchema.parse({
      role: 'super_admin', // cannot escalate to super_admin via office staff role endpoint
      reason: 'Attempted privilege escalation',
    })
  );

  const auditQuery = auditLogQuerySchema.parse({ actorType: 'super_admin', page: '1', limit: '25' });
  assert.equal(auditQuery.actorType, 'super_admin');

  for (const action of ['escalate_urgent', 'escalate', 'force_close', 'close', 'reopen', 'flag_review']) {
    const parsed = adminComplaintInterventionSchema.parse({
      action,
      reason: 'Valid administrative intervention reason',
    });
    assert.equal(parsed.action, action);
  }
});
