/**
 * Which providers a request is for: only those who activated that very service (Indoor Cleaning,
 * Elder Care…), not everyone in the wider group it belongs to. Used by Available Tasks, the admin
 * task checker and server.ts notifications, so they always agree. No Firebase imports.
 *
 * The approved service ids are kept on the provider's record as `activeServices`, because the
 * approvals themselves hold photos and ID documents and are too big to load with the task list.
 */
import { PROVIDER_LIST_SERVICES, findService, getCatalogServiceCategory } from '../data/serviceCatalog';
import type { ServiceVerification } from '../types';
import { serviceStanding } from './providerServices';

const groupOf = (serviceId: string) => {
  const item = findService(serviceId);
  return item ? getCatalogServiceCategory(item) : undefined;
};

/** Ids of the services an admin approved, whose group is on the provider's record. */
export function activeServiceIds(
  verifications: Record<string, Pick<ServiceVerification, 'status'>>,
  granted: string[],
): string[] {
  return Object.keys(verifications).filter((id) => serviceStanding(verifications[id], groupOf(id), granted) === 'active').sort();
}

/**
 * Whether a request is for someone with these active services. "Other" and services that can't be
 * activated have nobody of their own, so they go to those active in the group they fit best.
 */
export function isForServices(
  request: { serviceId?: unknown; serviceType?: unknown; serviceCategory?: unknown },
  activeIds: string[],
): boolean {
  const item = findService(String(request.serviceId ?? '')) || findService(String(request.serviceType ?? ''));
  if (item && PROVIDER_LIST_SERVICES.includes(item)) return activeIds.includes(item.id);
  return activeIds.some((id) => groupOf(id) === request.serviceCategory);
}
