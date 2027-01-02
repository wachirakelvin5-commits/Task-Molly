import { auth } from '../firebase';
import { getCatalogServiceCategory, ServiceItem } from '../data/serviceCatalog';
import type { LocationSelection } from '../components/LocationPicker';
import { saveAddress, type SavedAddress } from './savedAddress';
import { savePendingRequest, savePendingRequests } from './pendingRequestService';
import { createServiceRequest, createServiceRequests } from './serviceRequests';
import { TAILORING_CATEGORY, type Handover } from './tailoring';

/** What the request page and request popup collect. */
export interface RequestFormInput {
  service: ServiceItem;
  customTitle: string;
  clientName: string;
  /** From the signed-in account when it has one; the forms don't ask for it. */
  clientPhone?: string;
  location: LocationSelection;
  unitOrApartment: string;
  description: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTimeSlot: string; // 12-hour clock, e.g. "9:00 AM" (clockTime.ts)
  /** Tailoring only: how the garments get to and from the tailor. */
  handover?: Handover;
}

/** YYYY-MM-DD in the browser's own time zone, `daysAhead` days from today. */
export function localIsoDate(daysAhead = 0, now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatScheduledDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return isNaN(date.getTime())
    ? isoDate
    : date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function buildRequestPayload(input: RequestFormInput) {
  const isOther = input.service.id === 'other';
  const serviceName = isOther && input.customTitle.trim() ? input.customTitle.trim() : input.service.name;
  const address = input.location.fullAddress || input.location.specificAddress;
  const unit = input.unitOrApartment.trim();
  const serviceCategory = isOther ? undefined : getCatalogServiceCategory(input.service);

  return {
    title: serviceName,
    serviceType: serviceName,
    serviceId: input.service.id,
    serviceCategory,
    description: input.description.trim(),
    clientName: input.clientName.trim(),
    clientPhone: input.clientPhone?.trim() || '',
    location: unit ? `${unit}, ${address}` : address,
    neighborhood: input.location.neighborhood || 'Nairobi',
    specificAddress: input.location.specificAddress || input.location.fullAddress,
    unitOrApartment: unit,
    // Only ever saved in the private contact record (requestContact.ts).
    ...(input.location.gps ? { gps: input.location.gps } : {}),
    urgency: 'Scheduled',
    scheduledDate: input.scheduledDate,
    scheduledTimeSlot: input.scheduledTimeSlot,
    scheduledTime: `${formatScheduledDate(input.scheduledDate)} • ${input.scheduledTimeSlot}`,
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    // The rules require a handover choice on tailoring requests, and refuse it on others.
    ...(serviceCategory === TAILORING_CATEGORY ? { handover: input.handover ?? 'drop_off' } : {}),
  };
}

/**
 * Posts the request for the signed-in client. Guests' requests are kept in the browser
 * and posted after they sign in (see finalizePendingRequest).
 */
export async function submitServiceRequest(
  payload: ReturnType<typeof buildRequestPayload>,
  /** Remembered on this device, so the next request is one tap. */
  address?: SavedAddress,
  /** Re-edit: the open request this one takes the place of. */
  replaces?: Parameters<typeof createServiceRequest>[2],
  /** The provider never turned up for this job: report it and post it again. */
  missedJob?: Parameters<typeof createServiceRequest>[3]
): Promise<'created' | 'needs-login'> {
  const user = auth.currentUser;
  if (address) saveAddress(address.location, address.unit);
  if (!user) {
    savePendingRequest(payload);
    return 'needs-login';
  }
  await createServiceRequest(user.uid, payload, replaces, missedJob);
  return 'created';
}

/** Posts several requests from one form: all of them, or none. */
export async function submitServiceRequests(
  payloads: ReturnType<typeof buildRequestPayload>[],
  address: SavedAddress
): Promise<'created' | 'needs-login'> {
  const user = auth.currentUser;
  saveAddress(address.location, address.unit);
  if (!user) {
    savePendingRequests(payloads);
    return 'needs-login';
  }
  await createServiceRequests(user.uid, payloads);
  return 'created';
}
