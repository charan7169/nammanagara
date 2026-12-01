/**
 * Builds a closed [lng, lat] polygon ring approximating a circle around a GPS center.
 * Reused by both Zonal sub-area creation and Super Admin zone geo-tagging.
 */
export function buildPolygonAroundPoint(
  latitude: number,
  longitude: number,
  radiusMeters = 1500,
  vertices = 12
): Array<[number, number]> {
  const earthRadiusMeters = 6371000;
  const latRad = (latitude * Math.PI) / 180;
  const ring: Array<[number, number]> = [];

  for (let i = 0; i < vertices; i++) {
    const angle = (2 * Math.PI * i) / vertices;
    const dLat = (radiusMeters * Math.cos(angle)) / earthRadiusMeters;
    const dLng =
      (radiusMeters * Math.sin(angle)) /
      (earthRadiusMeters * Math.max(Math.cos(latRad), 0.01));

    const ptLat = Number((latitude + (dLat * 180) / Math.PI).toFixed(6));
    const ptLng = Number((longitude + (dLng * 180) / Math.PI).toFixed(6));
    ring.push([ptLng, ptLat]);
  }

  ring.push([ring[0][0], ring[0][1]]);
  return ring;
}
