// Keeps how to reach a client, and exactly where they live, off the request that every provider
// can read. Those details live in serviceRequests/<id>/private/contact, which only the client, the
// admins and the provider who took the request can read (firestore.rules). The request itself only
// says the general area, such as "Kilimani, Nairobi".

import { isGpsPoint, type GpsPoint } from './gpsPoint';
import { AREAS, NAIROBI_ROADS, areaCode } from './taskRef';

export interface RequestContact {
  clientPhone?: string;
  /** The full address, with the unit or apartment. */
  address?: string;
  /** The exact point, when the client used their device's location. */
  gps?: GpsPoint;
}

export const CONTACT_PATH = ['private', 'contact'] as const;

/** Fields that must never be saved on the request itself (the rules refuse new requests with them). */
export const CONTACT_FIELDS = ['clientPhone', 'clientEmail', 'address', 'specificAddress', 'unitOrApartment', 'gps'] as const;

/** Concierge requests have no address yet (conciergeRequest.ts). */
const NO_ADDRESS_YET = 'To be confirmed';
const UNKNOWN_AREA = 'Area not given';

const TOWNS: Record<string, string> = {
  NRB: 'Nairobi', MSA: 'Mombasa', KSM: 'Kisumu', NKR: 'Nakuru', ELD: 'Eldoret', THK: 'Thika', MKS: 'Machakos',
  NYR: 'Nyeri', NYK: 'Nanyuki', NVS: 'Naivasha', MLD: 'Malindi', KTL: 'Kitale', KKG: 'Kakamega', KRC: 'Kericho',
  MRU: 'Meru', EMB: 'Embu', KJD: 'Kajiado', KBU: 'Kiambu',
};

// Single buildings, not areas: naming one would say where the client is.
const BUILDINGS = ['yaya centre', 'sarit', 'two rivers', 'garden city', 'adams arcade'];
const byLength = (a: string, b: string) => b.length - a.length;
// Area names by town code, longest first so "nairobi west" wins over "nairobi".
const ESTATES = new Map(AREAS.map(([code, names]) => [code, names.filter((n) => !BUILDINGS.includes(n)).sort(byLength)]));
const ROADS = [...NAIROBI_ROADS].sort(byLength);

const titleCase = (name: string) =>
  name === 'cbd' ? 'CBD' : name.replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase()).replace(/\bRd$/, 'Road');

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * The part of an address everyone may see: an estate and town, never a building, road number or
 * unit. It always gives the same task reference code as the full address (taskRef.ts), so
 * references like "task_128_NRB" don't change.
 */
export function publicArea(address: string, neighborhood = ''): { area: string; location: string } {
  const code = areaCode(address);
  const town = TOWNS[code];
  if (!town) return { area: UNKNOWN_AREA, location: UNKNOWN_AREA };

  // The area picked from the address search, unless it is a stand-in ("Nairobi Area") or looks like
  // part of an address. Otherwise look for an estate, then a main road, in what was typed.
  const picked = neighborhood.trim();
  const usable = picked.length > 0 && picked.length <= 40 && !/\d|^nairobi( area)?$/i.test(picked) && !BUILDINGS.includes(picked.toLowerCase());
  const typed = ` ${address.toLowerCase().replace(/[^a-z']+/g, ' ')} `;
  const found = [...(ESTATES.get(code) || []), ...(code === 'NRB' ? ROADS : [])].find(
    (name) => name !== town.toLowerCase() && typed.includes(` ${name} `),
  );
  const area = usable ? picked : found ? titleCase(found) : town;

  const location = area.toLowerCase() === town.toLowerCase() ? town : `${area}, ${town}`;
  // An area name can belong to another town's list; the town alone always gives the right code.
  return areaCode(location) === code ? { area, location } : { area: town, location: town };
}

/**
 * Splits what a request form collects into the private contact record and what may go on the
 * request. Also used on requests saved before this split existed. `contact` is null when there is
 * nothing private to keep.
 */
export function splitContact<T extends Record<string, any>>(request: T): { contact: RequestContact | null; publicFields: T } {
  const publicFields: Record<string, any> = { ...request };
  for (const field of CONTACT_FIELDS) delete publicFields[field];

  const typed = text(request.address) || text(request.location);
  if (typed && typed !== NO_ADDRESS_YET) {
    const { area, location } = publicArea(typed, text(request.neighborhood));
    publicFields.location = location;
    publicFields.neighborhood = area;
  }

  const contact: RequestContact = {};
  const phone = text(request.clientPhone);
  if (phone) contact.clientPhone = phone.slice(0, 40);
  // Only keep an address that says more than the area already does.
  const parts = [typed, text(request.specificAddress), text(request.unitOrApartment)].filter(Boolean);
  const address = parts.filter((part, i) => i === 0 || !parts[0].includes(part)).reverse().join(', ');
  if (address && address !== NO_ADDRESS_YET && address !== publicFields.location) contact.address = address.slice(0, 300);

  if (isGpsPoint(request.gps)) contact.gps = { lat: request.gps.lat, lng: request.gps.lng, accuracy: request.gps.accuracy };

  return { contact: Object.keys(contact).length > 0 ? contact : null, publicFields: publicFields as T };
}

/** The people `contact` is for, matching firestore.rules: the client, and the provider who took the request until sign-off. */
export function mayReadContact(request: Record<string, any>, uid: string): boolean {
  if (request.clientId === uid) return !['completed', 'cancelled'].includes(request.status);
  return request.providerId === uid && ['assigned', 'in-progress', 'awaiting-confirmation'].includes(request.status);
}

/** True for a request saved before the split, whose private details every provider can still read. */
export function exposesContact(request: Record<string, any>): boolean {
  return CONTACT_FIELDS.some((field) => field in request) || splitContact(request).publicFields.location !== request.location;
}
