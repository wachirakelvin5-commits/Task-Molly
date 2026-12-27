// The address on the client's last request, kept only in this browser so the next request is one
// tap. Cleared on sign-out, because phones are shared.
import type { LocationSelection } from '../components/LocationAutocomplete';
import { isGpsPoint } from './gpsPoint';

export interface SavedAddress {
  location: LocationSelection;
  unit: string;
}

const KEY = 'taskmolly_last_address';

export function saveAddress(location: LocationSelection, unit: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ location, unit: unit.trim() }));
  } catch { /* storage unavailable: they type it again next time */ }
}

export function loadAddress(): SavedAddress | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    const { fullAddress, neighborhood, specificAddress, gps } = saved?.location ?? {};
    if (![fullAddress, neighborhood, specificAddress, saved?.unit].every((v) => typeof v === 'string') || !fullAddress) return null;
    return { location: { fullAddress, neighborhood, specificAddress, ...(isGpsPoint(gps) ? { gps } : {}) }, unit: saved.unit };
  } catch {
    return null;
  }
}

export function forgetAddress(): void {
  try {
    localStorage.removeItem(KEY);
  } catch { /* storage unavailable */ }
}
