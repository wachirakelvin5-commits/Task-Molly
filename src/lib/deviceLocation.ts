// Finds where the client is, for "Use my current location" on the request forms, and builds
// readable addresses from Photon (OpenStreetMap), the free address lookup the forms already use.

import { ROUGH_ACCURACY_M } from './gpsPoint';

export interface Point {
  lat: number;
  lon: number;
}

export interface ResolvedAddress {
  /** What the location box shows, such as "TRM Drive, Roysambu, Nairobi". */
  fullAddress: string;
  /** Estate or town only, never a street or building: every provider can see it (requestContact.ts). */
  neighborhood: string;
  specificAddress: string;
}

export type LocationProblem = 'unsupported' | 'blocked' | 'not-found' | 'no-address' | 'outside-kenya';

export const LOCATION_MESSAGES: Record<LocationProblem, string> = {
  unsupported: "This browser can't share your location. Please type your estate or road.",
  blocked: 'Location is blocked for this site. Allow it in your browser settings and try again, or type your estate or road.',
  'not-found': "We couldn't find your location. Check that location is on, then try again, or type your estate or road.",
  'no-address': "We couldn't get the address of your location. Please type your estate or road.",
  'outside-kenya': 'You seem to be outside Kenya. Please type the address where the job is.',
};

export class LocationError extends Error {
  constructor(public readonly problem: LocationProblem) {
    super(LOCATION_MESSAGES[problem]);
  }
}

const NAIROBI: Point = { lat: -1.286389, lon: 36.817223 };
const KENYA_BBOX = '33.9,-4.9,41.95,5.5';

const clean = (value: unknown) => (typeof value === 'string' ? value.trim().replace(/\s+(county|division|ward)$/i, '') : '');

/** The parts in order, without blanks or repeats. */
function joinParts(parts: string[]): string {
  const seen = new Set<string>();
  return parts
    .filter((part) => {
      const key = part.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
}

/**
 * Turns one Photon result into an address, using the town it is really in. `detail` is how much to
 * name: the `place` itself (search results), only its `road` (GPS: the nearest place on the map is
 * often a neighbour's shop, not where the client is), or only the `area`. Null when it names nothing.
 */
export function addressFromPhoton(props: Record<string, unknown>, detail: 'place' | 'road' | 'area' = 'place'): ResolvedAddress | null {
  const district = clean(props.district) || clean(props.suburb);
  const city = clean(props.city);
  const county = clean(props.county) || clean(props.state);
  const neighborhood = district || city || county;
  const name = clean(props.name);
  const street = clean(props.street);
  const isRoad = props.osm_key === 'highway' || props.type === 'street';
  const exact = detail === 'place' ? [name, street] : detail === 'road' ? [street || (isRoad ? name : '')] : [];
  const fullAddress = joinParts([...exact, district, city, county]);
  if (!fullAddress) return null;
  return { fullAddress, neighborhood, specificAddress: exact.find(Boolean) || neighborhood };
}

/** Address search in Kenya, nearest to `near` first (the client if known, otherwise central Nairobi). */
export function searchUrl(query: string, near: Point | null): string {
  const { lat, lon } = near ?? NAIROBI;
  // Two decimals is about 1 km: enough to rank by distance without sending the exact spot.
  return `https://photon.komoot.io/api/?q=${encodeURIComponent(query.trim())}&lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}&bbox=${KENYA_BBOX}&limit=6`;
}

/** True only when the client has already allowed location, so looking it up won't open a prompt. */
export async function locationAlreadyAllowed(): Promise<boolean> {
  try {
    if (!navigator.geolocation || !navigator.permissions) return false;
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
  } catch {
    return false; // Older Safari can't say; the client taps the button instead.
  }
}

const readPosition = (options: PositionOptions) =>
  new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, options));

const PERMISSION_DENIED = 1;

/** The device's position: exact GPS first, then the quicker Wi-Fi or network fix (indoors GPS often fails). */
export async function getDevicePosition(): Promise<Point & { accuracy: number }> {
  if (!navigator.geolocation) throw new LocationError('unsupported');
  const attempts: PositionOptions[] = [
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
  ];
  for (const options of attempts) {
    try {
      const { coords } = await readPosition(options);
      return { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy };
    } catch (error) {
      if ((error as GeolocationPositionError)?.code === PERMISSION_DENIED) throw new LocationError('blocked');
    }
  }
  throw new LocationError('not-found');
}

/** The road and area at a position. Rough fixes give the area only, not a road that may be wrong. */
export async function addressAt(position: Point & { accuracy: number }): Promise<ResolvedAddress> {
  let props: Record<string, unknown> | undefined;
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${position.lat}&lon=${position.lon}`);
    if (res.ok) props = (await res.json()).features?.[0]?.properties;
  } catch {
    // Offline or the lookup is down: reported below.
  }
  if (!props) throw new LocationError('no-address');
  if (typeof props.countrycode === 'string' && props.countrycode.toUpperCase() !== 'KE') throw new LocationError('outside-kenya');
  const address = addressFromPhoton(props, position.accuracy > ROUGH_ACCURACY_M ? 'area' : 'road');
  if (!address) throw new LocationError('no-address');
  return address;
}
