// Re-edit: turns a saved request back into what the request form collects, so it opens filled in.
import { ServiceItem, findService } from '../data/serviceCatalog';
import { journeyFor } from '../data/serviceJourneys';
import type { LocationSelection } from '../components/LocationAutocomplete';
import type { Meridiem } from './clockTime';
import type { RequestContact } from './requestContact';
import { PREMIUM_MONTHS, type Preferences, type PremiumMonths, cleanPreferences } from './requestJourney';
import { isHandover, type Handover } from './tailoring';

export interface RequestFormValues {
  service: ServiceItem;
  customTitle: string;
  clientName: string;
  clientPhone?: string;
  location: LocationSelection;
  unitOrApartment: string;
  description: string;
  preferences: Preferences;
  notes: string;
  premiumMonths: PremiumMonths | null;
  scheduledDate: string;
  time: string;
  meridiem: Meridiem | null;
  handover: Handover;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Undoes composeDescription (requestJourney.ts): the person's own words and notes, without the added lines. */
export function splitDescription(request: Record<string, any>, serviceId: string): { description: string; notes: string } {
  let rest = text(request.description);
  if (request.durationMonths) rest = rest.replace(/^Premium plan: [^\n]*\n*/, '');
  let notes = '';
  if (journeyFor(serviceId)?.notesPrompt) {
    const found = rest.match(/(?:^|\n\n)Notes: (?![\s\S]*\n\nNotes: )([\s\S]*)$/);
    if (found) {
      notes = found[1].trim();
      rest = rest.slice(0, found.index);
    }
  }
  if (request.preferences) rest = rest.replace(/(?:^|\n\n)Your choices:(?:\n\u2022 [^\n]*)+\s*$/, '');
  return { description: rest.trim(), notes };
}

/** `today` is YYYY-MM-DD: a date that has passed moves to today, because the form can't take past dates. */
export function requestToForm(request: Record<string, any>, contact: RequestContact | null, today: string): RequestFormValues {
  const known = findService(request.serviceId) || findService(request.serviceType);
  const service = known || findService('other')!;
  const { description, notes } = splitDescription(request, service.id);

  // The saved address is "building and house number, place"; the place starts after the first comma.
  const address = text(contact?.address);
  const comma = address.indexOf(',');
  const area = text(request.location);
  const place = comma > 0 ? address.slice(comma + 1).trim() : address || (area === 'To be confirmed' ? '' : area);

  const clock = text(request.scheduledTimeSlot).match(/^(\d{1,2}:\d{2}) (AM|PM)$/);
  const date = text(request.scheduledDate);

  return {
    service,
    customTitle: service.id === 'other' ? text(request.serviceType) : '',
    clientName: text(request.clientName),
    clientPhone: contact?.clientPhone,
    location: {
      fullAddress: place,
      neighborhood: text(request.neighborhood),
      specificAddress: place,
      ...(contact?.gps ? { gps: contact.gps } : {}),
    },
    unitOrApartment: comma > 0 ? address.slice(0, comma).trim() : '',
    description,
    preferences: cleanPreferences(service.id, request.preferences || {}),
    notes,
    premiumMonths: request.requestKind === 'premium'
      ? PREMIUM_MONTHS.find((m) => m === request.durationMonths) ?? 3
      : null,
    scheduledDate: date > today ? date : today,
    time: clock ? clock[1] : '',
    meridiem: clock ? (clock[2] as Meridiem) : null,
    handover: isHandover(request.handover) ? request.handover : 'drop_off',
  };
}
