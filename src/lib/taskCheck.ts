// Task checker on the admin site (src/pages/AdminTaskCheck.tsx): which open tasks each provider
// should be seeing, and whether every service they're approved for has its category saved.
import type { ServiceVerification } from '../types';
import { findService, getCatalogServiceCategory } from '../data/serviceCatalog';
import { isBlockedAccount, type AccountRecord } from './accountStatus';
import { isForServices } from './serviceMatch';
import { serviceStanding, type ServiceStanding } from './providerServices';
import { SERVICE_CATEGORIES, isRequestExpired, whyNotOffered, type ServiceCategory } from './requestModel';

export interface CheckedRequest {
  id: string;
  status?: string;
  serviceCategory?: string;
  serviceType?: string;
  serviceId?: string;
  clientId?: string;
  rejectedProviderIds?: string[];
  postedAt?: any;
  createdAt?: any;
}

export interface CheckedService {
  id: string;
  name: string;
  category?: string;
  standing: ServiceStanding;
  /** True when the approval is only on the old user record, from before admins reviewed documents. */
  old: boolean;
}

export interface ProviderCheck {
  uid: string;
  name: string;
  blocked: boolean;
  services: CheckedService[];
  /** Services whose requests reach them. */
  active: string[];
  /** Groups saved on their record. */
  categories: ServiceCategory[];
  /** Approved services whose category isn't saved: no requests reach them for these. */
  problems: CheckedService[];
  /** Open tasks they should see now. */
  visible: number;
  leftOut: { expired: number; turnedDown: number; own: number };
}

type VerificationLite = Pick<ServiceVerification, 'serviceId' | 'serviceName' | 'status'>;

export function checkProvider(
  user: AccountRecord & { serviceVerifications?: Record<string, VerificationLite> },
  submitted: VerificationLite[],
  requests: CheckedRequest[],
  now = Date.now(),
): ProviderCheck {
  const saved = Array.isArray(user.services) ? user.services : [];
  const categories = SERVICE_CATEGORIES.filter((c) => saved.includes(c));
  const blocked = isBlockedAccount(user);

  // Same order as the provider's own page: what they submitted for review replaces an old record.
  const byService = new Map<string, { v: VerificationLite; old: boolean }>();
  for (const [id, v] of Object.entries(user.serviceVerifications || {})) byService.set(id, { v: { ...v, serviceId: id }, old: true });
  for (const v of submitted) byService.set(v.serviceId, { v, old: false });

  const services = [...byService.values()].map(({ v, old }): CheckedService => {
    const item = findService(v.serviceId);
    const category = item ? getCatalogServiceCategory(item) : undefined;
    return { id: v.serviceId, name: item?.name || v.serviceName || v.serviceId, category, old, standing: serviceStanding(v, category, saved) };
  }).filter((s) => s.standing !== 'none');

  const active = services.filter((s) => s.standing === 'active').map((s) => s.id);
  const leftOut = { expired: 0, turnedDown: 0, own: 0 };
  let visible = 0;
  for (const r of requests) {
    if (r.status !== 'pending' || !(categories as string[]).includes(r.serviceCategory || '') || !isForServices(r, active)) continue;
    const why = whyNotOffered(r, user.uid, now);
    if (why) leftOut[why]++;
    else if (!blocked) visible++;
  }

  return {
    uid: user.uid,
    name: user.displayName || 'No name',
    blocked,
    services,
    active,
    categories,
    problems: services.filter((s) => s.standing === 'resend'),
    visible,
    leftOut,
  };
}

/** Per category: open tasks now, active providers in it, and open tasks for a service none of them has activated. */
export function categoryCoverage(checks: ProviderCheck[], requests: CheckedRequest[], now = Date.now()) {
  return SERVICE_CATEGORIES.map((category) => {
    const open = requests.filter((r) => r.status === 'pending' && r.serviceCategory === category && !isRequestExpired(r, now));
    const pros = checks.filter((c) => !c.blocked && c.categories.includes(category));
    return {
      category,
      open: open.length,
      providers: pros.filter((c) => c.services.some((s) => s.standing === 'active' && s.category === category)).length,
      unseen: open.filter((r) => !pros.some((c) => isForServices(r, c.active))).length,
    };
  });
}
