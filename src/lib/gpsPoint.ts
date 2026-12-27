// The exact point a client is at, saved with the private contact record (requestContact.ts) so the
// provider they confirm can open directions. Same limits as isValidGps() in firestore.rules.

export interface GpsPoint {
  lat: number;
  lng: number;
  /** Metres the point may be off by. */
  accuracy: number;
}

/** A fix less exact than this (metres) can't be trusted to name the right street or guide anyone. */
export const ROUGH_ACCURACY_M = 300;

const between = (value: unknown, min: number, max: number) => typeof value === 'number' && value >= min && value <= max;

export function isGpsPoint(value: unknown): value is GpsPoint {
  const p = value as GpsPoint | null | undefined;
  return !!p && typeof p === 'object' && between(p.lat, -5, 6) && between(p.lng, 33, 42) && between(p.accuracy, 0, ROUGH_ACCURACY_M);
}

/** The point to save (to about 1 m), or null when it is too rough or outside Kenya. */
export function toGpsPoint(position: { lat: number; lon: number; accuracy: number }): GpsPoint | null {
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  const point = { lat: round(position.lat), lng: round(position.lon), accuracy: Math.ceil(position.accuracy) };
  return isGpsPoint(point) ? point : null;
}

/** An ordinary link that opens directions in Google Maps: no API key, no charge. */
export function directionsUrl({ lat, lng }: GpsPoint): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
