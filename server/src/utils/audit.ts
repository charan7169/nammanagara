import { PoolClient } from 'pg';
import { ActorType } from '../types';

export interface AuditLogInput {
  actorType: ActorType;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

/**
 * Persists an immutable audit trail entry inside an active database transaction.
 */
export async function recordAuditLog(
  client: PoolClient,
  entry: AuditLogInput
): Promise<void> {
  await client.query(
    `
      INSERT INTO audit_logs (
        actor_type,
        actor_id,
        action,
        entity_type,
        entity_id,
        old_data,
        new_data,
        ip_address
      )
      VALUES ($1::actor_type_enum, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8::inet)
    `,
    [
      entry.actorType,
      entry.actorId,
      entry.action,
      entry.entityType,
      entry.entityId ?? null,
      entry.oldData ? JSON.stringify(entry.oldData) : null,
      entry.newData ? JSON.stringify(entry.newData) : null,
      entry.ipAddress ?? null,
    ]
  );
}
