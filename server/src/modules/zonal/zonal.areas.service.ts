import { getClient, query } from '../../config/database';
import { AppError } from '../../middleware/errorHandler';
import { ActorType, Coordinate } from '../../types';
import { recordAuditLog } from '../../utils/audit';
import { normalizeRingCoordinates } from './zonal.validation';

export interface ZonalCollectionArea {
  id: string;
  zonalOfficeId: string;
  name: string;
  code: string;
  wardNumber: string | null;
  isActive: boolean;
  boundary: Coordinate[];
  complaintCount: number;
  resolvedComplaintCount: number;
  assignedUnitCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectionAreaInput {
  name: string;
  code: string;
  wardNumber?: string | null;
  isActive?: boolean;
  coordinates: Array<[number, number] | Coordinate>;
}

interface AreaRow {
  id: string;
  zonal_office_id: string;
  name: string;
  code: string;
  ward_number: string | null;
  is_active: boolean;
  geojson: { type: string; coordinates: number[][][] } | null;
  complaint_count: string;
  resolved_count: string;
  unit_count: string;
  created_at: Date;
  updated_at: Date;
}

function mapAreaRow(row: AreaRow): ZonalCollectionArea {
  const ring = row.geojson?.coordinates?.[0] ?? [];
  const boundary: Coordinate[] = ring.map(([lng, lat]) => ({
    lat: Number(lat),
    lng: Number(lng),
  }));

  return {
    id: row.id,
    zonalOfficeId: row.zonal_office_id,
    name: row.name,
    code: row.code,
    wardNumber: row.ward_number,
    isActive: row.is_active,
    boundary,
    complaintCount: Number(row.complaint_count ?? 0),
    resolvedComplaintCount: Number(row.resolved_count ?? 0),
    assignedUnitCount: Number(row.unit_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function validateAndBuildPolygonGeoJson(
  rawPoints: Array<[number, number] | Coordinate>
): Promise<string> {
  const ring = normalizeRingCoordinates(rawPoints);
  if (ring.length < 4) {
    throw new AppError('Collection area polygon requires at least 3 distinct vertices', 400);
  }

  const geoJson = JSON.stringify({
    type: 'Polygon',
    coordinates: [ring],
  });

  const validity = await query<{ is_valid: boolean; reason: string; area_sqm: number }>(
    `
      SELECT
        ST_IsValid(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) AS is_valid,
        ST_IsValidReason(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)) AS reason,
        ST_Area(ST_SetSRID(ST_GeomFromGeoJSON($1), 4326)::geography) AS area_sqm
    `,
    [geoJson]
  );

  const check = validity.rows[0];
  if (!check?.is_valid) {
    throw new AppError(`Invalid geographical polygon boundary: ${check?.reason ?? 'self-intersecting or malformed'}`, 400);
  }

  if (!check.area_sqm || check.area_sqm < 100) {
    throw new AppError('Collection area polygon is too small; draw a valid ward or zone boundary', 400);
  }

  return geoJson;
}

const areaSelectSql = `
  SELECT
    ca.id,
    ca.zonal_office_id,
    ca.name,
    ca.code,
    ca.ward_number,
    ca.is_active,
    ST_AsGeoJSON(ca.boundary::geometry)::json AS geojson,
    (SELECT COUNT(*) FROM complaints c WHERE c.collection_area_id = ca.id)::text AS complaint_count,
    (SELECT COUNT(*) FROM complaints c WHERE c.collection_area_id = ca.id AND c.status IN ('completed', 'verified', 'closed'))::text AS resolved_count,
    (SELECT COUNT(*) FROM collector_unit_area_assignments cua WHERE cua.collection_area_id = ca.id AND cua.unassigned_at IS NULL)::text AS unit_count,
    ca.created_at,
    ca.updated_at
  FROM collection_areas ca
`;

export async function listCollectionAreas(zonalOfficeId: string): Promise<ZonalCollectionArea[]> {
  const res = await query<AreaRow>(
    `${areaSelectSql}
      WHERE ca.zonal_office_id = $1
      ORDER BY ca.is_active DESC, ca.name ASC`,
    [zonalOfficeId]
  );
  return res.rows.map(mapAreaRow);
}

export async function createCollectionArea(
  zonalOfficeId: string,
  officerId: string,
  input: CollectionAreaInput,
  ipAddress?: string
): Promise<ZonalCollectionArea> {
  const geoJson = await validateAndBuildPolygonGeoJson(input.coordinates);
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const insertRes = await client.query<{ id: string }>(
      `
        INSERT INTO collection_areas (zonal_office_id, name, code, ward_number, boundary, is_active)
        VALUES ($1, $2, $3, $4, ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)::geography, $6)
        RETURNING id
      `,
      [
        zonalOfficeId,
        input.name.trim(),
        input.code.trim().toUpperCase(),
        input.wardNumber?.trim() || null,
        geoJson,
        input.isActive ?? true,
      ]
    );
    const areaId = insertRes.rows[0].id;

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'collection_area.created',
      entityType: 'collection_area',
      entityId: areaId,
      newData: {
        name: input.name.trim(),
        code: input.code.trim().toUpperCase(),
        wardNumber: input.wardNumber?.trim() || null,
        zonalOfficeId,
      },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');

    // Backfill unallocated complaints inside this new area's polygon and trigger allocation
    if (input.isActive !== false) {
      await query(
        `
          UPDATE complaints c
          SET collection_area_id = $1, zonal_office_id = $2, updated_at = NOW()
          FROM collection_areas ca
          WHERE ca.id = $1
            AND c.collection_area_id IS NULL
            AND ca.boundary IS NOT NULL
            AND ST_Covers(ca.boundary::geometry, c.location::geometry)
        `,
        [areaId, zonalOfficeId]
      ).catch(() => undefined);
    }

    const created = await query<AreaRow>(`${areaSelectSql} WHERE ca.id = $1`, [areaId]);
    return mapAreaRow(created.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function updateCollectionArea(
  zonalOfficeId: string,
  officerId: string,
  areaId: string,
  input: CollectionAreaInput,
  ipAddress?: string
): Promise<ZonalCollectionArea> {
  const geoJson = await validateAndBuildPolygonGeoJson(input.coordinates);
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const existingRes = await client.query<{
      id: string;
      name: string;
      code: string;
      ward_number: string | null;
      is_active: boolean;
    }>(
      `
        SELECT id, name, code, ward_number, is_active
        FROM collection_areas
        WHERE id = $1 AND zonal_office_id = $2
        FOR UPDATE
      `,
      [areaId, zonalOfficeId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('Collection area not found in your zonal office', 404);
    }

    await client.query(
      `
        UPDATE collection_areas
        SET name = $1,
            code = $2,
            ward_number = $3,
            boundary = ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)::geography,
            is_active = $5,
            updated_at = NOW()
        WHERE id = $6 AND zonal_office_id = $7
      `,
      [
        input.name.trim(),
        input.code.trim().toUpperCase(),
        input.wardNumber?.trim() || null,
        geoJson,
        input.isActive ?? existing.is_active,
        areaId,
        zonalOfficeId,
      ]
    );

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: 'collection_area.updated',
      entityType: 'collection_area',
      entityId: areaId,
      oldData: {
        name: existing.name,
        code: existing.code,
        wardNumber: existing.ward_number,
        isActive: existing.is_active,
      },
      newData: {
        name: input.name.trim(),
        code: input.code.trim().toUpperCase(),
        wardNumber: input.wardNumber?.trim() || null,
        isActive: input.isActive ?? existing.is_active,
      },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');

    const updated = await query<AreaRow>(`${areaSelectSql} WHERE ca.id = $1`, [areaId]);
    return mapAreaRow(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function toggleCollectionAreaStatus(
  zonalOfficeId: string,
  officerId: string,
  areaId: string,
  isActive: boolean,
  ipAddress?: string
): Promise<ZonalCollectionArea> {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const existingRes = await client.query<{ id: string; is_active: boolean }>(
      `
        SELECT id, is_active
        FROM collection_areas
        WHERE id = $1 AND zonal_office_id = $2
        FOR UPDATE
      `,
      [areaId, zonalOfficeId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new AppError('Collection area not found in your zonal office', 404);
    }

    await client.query(
      `
        UPDATE collection_areas
        SET is_active = $1, updated_at = NOW()
        WHERE id = $2 AND zonal_office_id = $3
      `,
      [isActive, areaId, zonalOfficeId]
    );

    await recordAuditLog(client, {
      actorType: ActorType.OFFICE_USER,
      actorId: officerId,
      action: isActive ? 'collection_area.activated' : 'collection_area.deactivated',
      entityType: 'collection_area',
      entityId: areaId,
      oldData: { isActive: existing.is_active },
      newData: { isActive },
      ipAddress: ipAddress ?? null,
    });

    await client.query('COMMIT');

    const updated = await query<AreaRow>(`${areaSelectSql} WHERE ca.id = $1`, [areaId]);
    return mapAreaRow(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
