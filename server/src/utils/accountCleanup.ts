import type { PoolClient } from 'pg';

/**
 * Completely removes a driver record and all dependent/credential rows from PostgreSQL.
 */
export async function hardDeleteDriver(
  client: PoolClient,
  driverId: string
): Promise<void> {
  await client.query(
    `
      UPDATE collector_units
      SET current_driver_id = NULL,
          duty_status = 'off_duty',
          is_available = false,
          updated_at = NOW()
      WHERE current_driver_id = $1
    `,
    [driverId]
  );

  await client.query(
    `DELETE FROM collector_unit_driver_history WHERE driver_id = $1`,
    [driverId]
  );
  await client.query(
    `UPDATE collection_tasks SET assigned_driver_id = NULL WHERE assigned_driver_id = $1`,
    [driverId]
  );
  await client.query(
    `DELETE FROM task_assignments WHERE driver_id = $1`,
    [driverId]
  );
  await client.query(
    `DELETE FROM notifications WHERE recipient_type = 'driver' AND recipient_id = $1`,
    [driverId]
  );
  await client.query(`DELETE FROM drivers WHERE id = $1`, [driverId]);
}
