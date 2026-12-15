/**
 * Small geography helpers shared by the field app and the server (spec §10).
 * Pure; no dependencies.
 */
export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres (haversine). */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface AreaCheck {
  inside: boolean;
  distanceM: number;
  /** How far outside the circle (0 when inside). */
  outsideByM: number;
}

/** Inside a circle when the distance to the centre is at most the radius. */
export function checkArea(point: LatLng, centre: LatLng, radiusM: number): AreaCheck {
  const distanceM = distanceMeters(point, centre);
  return { inside: distanceM <= radiusM, distanceM, outsideByM: Math.max(0, distanceM - radiusM) };
}

/** "3.2 km" / "450 m". */
export function formatDistance(m: number): string {
  return m >= 1000 ? `${(Math.round(m / 100) / 10).toLocaleString("en")} km` : `${Math.round(m)} m`;
}
