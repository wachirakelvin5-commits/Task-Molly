// "Build Your Own Requests": several services on one form. Each service becomes its own request,
// so it reaches the providers who do that work, and is accepted, finished and charged on its own.
import type { ServiceItem } from '../data/serviceCatalog';
import { CLIENT_SERVICE_CHARGE_KES } from './requestModel';

/** They are saved together in one batch, and the rules look up at most 20 records per save. */
export const MAX_SERVICES = 10;

/** Tap a service to pick it, tap again to drop it. Kept in the order they were tapped. */
export function toggleService(picked: ServiceItem[], service: ServiceItem): ServiceItem[] {
  if (picked.some((s) => s.id === service.id)) return picked.filter((s) => s.id !== service.id);
  return picked.length < MAX_SERVICES ? [...picked, service] : picked;
}

/** What is still missing on the details step, or null when every service says what is needed. */
export function missingDetails(picked: ServiceItem[], details: Record<string, string>): string | null {
  if (!picked.length) return 'Please tap the services you need';
  const empty = picked.find((s) => !details[s.id]?.trim());
  return empty ? `Please fill in: ${empty.name}` : null;
}

export const servicesLabel = (count: number) => `${count} ${count === 1 ? 'service' : 'services'}`;

export function chargeNote(count: number): string {
  const each = `KES ${CLIENT_SERVICE_CHARGE_KES}`;
  return count === 1
    ? `Service charge: ${each}, paid once the job is completed.`
    : `Service charge: ${each} per service, KES ${CLIENT_SERVICE_CHARGE_KES * count} in total. You pay for each one once it is completed.`;
}
