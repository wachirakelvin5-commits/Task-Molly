/**
 * Pure request model: statuses, categories, expiry and date helpers.
 * No Firebase imports, so this can be used from unit tests and server code.
 */

/**
 * Service request lifecycle (enforced by firestore.rules):
 *
 *   pending ──(provider accepts)──▶ assigned
 *      ▲                              │
 *      └──(older versions of the app: client turns the pro down)
 *
 *   accepted: only from older versions of the app, where the client confirmed or turned down the
 *   provider first (accepted ──▶ assigned, or back to pending).
 *
 *   assigned ──(start time, see jobStart.ts)──▶ in-progress ──(provider marks done)──▶ awaiting-confirmation
 *   awaiting-confirmation ──(client signs off)──▶ completed
 *
 *   pending | accepted | assigned ──(client cancels)──▶ cancelled
 */
export type RequestStatus =
  | 'pending'
  | 'accepted'
  | 'assigned'
  | 'in-progress'
  | 'awaiting-confirmation'
  | 'completed'
  | 'cancelled';

export const SERVICE_CATEGORIES = [
  'Cleaning & Domestic',
  'Plumbing & Water',
  'Electrical & Solar',
  'Repairs & Fundi',
  'Outdoor & Relocation',
  'Tailoring & Alterations',
] as const;

export type ServiceCategory = typeof SERVICE_CATEGORIES[number];

// Pending requests stop being offered to providers this long after they were (re)posted.
export const REQUEST_EXPIRY_MS = 3 * 60 * 60 * 1000;

export const STATUS_LABELS: Record<RequestStatus, string> = {
  pending: 'Waiting for a pro',
  accepted: 'Pro found – confirm',
  assigned: 'Accepted',
  'in-progress': 'In progress',
  'awaiting-confirmation': 'Awaiting sign-off',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

// Exact names from the request forms' service catalogue, where keywords alone would misfile them.
const EXACT_CATEGORY: Record<string, ServiceCategory> = {
  'Water Tank Scrubbing & Disinfection': 'Cleaning & Domestic',
  'Solar Water Heater Installation & Repair': 'Plumbing & Water',
  'Instant Shower 7.5kW Wiring & Fitting': 'Electrical & Solar',
  'Appliance Repair (Washing Machine / Fridge)': 'Repairs & Fundi',
  'Car Wash (Home Service Detailing)': 'Cleaning & Domestic',
};

// Checked in order; the first match wins.
const CATEGORY_KEYWORDS: [RegExp, ServiceCategory][] = [
  [/tailor|alteration|seamstress|\bhem(s|ming)?\b|\bsew|stitch|\bzips?\b|\bzipper/, 'Tailoring & Alterations'],
  [/appliance|fridge|washing machine|cooker|oven|gas tech|tv mount|wall bracket/, 'Repairs & Fundi'],
  [/internet|cable|wifi|dstv/, 'Outdoor & Relocation'],
  [/electr|solar|inverter|breaker|wiring|socket|cctv|security/, 'Electrical & Solar'],
  [/plumb|pipe|leak|tap|sink|drain|toilet|water|shower|borehole/, 'Plumbing & Water'],
  [/clean|mama fua|laundry|wash|cook|meal|chef|babysit|nanny|child|domestic|house ?help|ironing|helper|elder|care\b|caregiver|dog|\bpets?\b|walking/, 'Cleaning & Domestic'],
  [/fundi|handyman|carpent|lock|\bdoor|furniture|repair|mason|tile|weld/, 'Repairs & Fundi'],
  [/outdoor|garden|landscap|lawn|paint|skim|mover|moving|reloc|pest|fumig|errand|concierge|waste|junk|rubbish|garbage|event|pool/, 'Outdoor & Relocation'],
];

/** Maps any service name (catalogue item, quick-pick label, AI free text, legacy value) to a category. */
export function getServiceCategory(serviceName: string | undefined | null): ServiceCategory {
  const name = (serviceName || '').trim();
  if ((SERVICE_CATEGORIES as readonly string[]).includes(name)) return name as ServiceCategory;
  if (EXACT_CATEGORY[name]) return EXACT_CATEGORY[name];
  const lower = name.toLowerCase();
  for (const [pattern, category] of CATEGORY_KEYWORDS) {
    if (pattern.test(lower)) return category;
  }
  // Unrecognised requests go to general handymen rather than being invisible to everyone.
  return 'Repairs & Fundi';
}

/** Converts a provider's saved services (possibly legacy service names) to unique categories. */
export function normalizeProviderCategories(services: string[] | undefined | null): ServiceCategory[] {
  return Array.from(new Set((services || []).map(getServiceCategory)));
}

export function toDate(value: any): Date | null {
  if (!value) return null;
  if (typeof value.toDate === 'function') return value.toDate();
  if (value instanceof Date) return value;
  const parsed = new Date(value);
  return isNaN(parsed.getTime()) ? null : parsed;
}

export function isRequestExpired(request: { status?: string; postedAt?: any; createdAt?: any }, now = Date.now()): boolean {
  if (request.status !== 'pending') return false;
  const posted = toDate(request.postedAt) || toDate(request.createdAt);
  // A missing timestamp means the server write hasn't landed yet: treat as fresh.
  if (!posted) return false;
  return now - posted.getTime() > REQUEST_EXPIRY_MS;
}

/**
 * Why an open request in a provider's category isn't offered to them, or null when it is. Used by
 * the provider's Available Tasks and by the admin task checker, so the two always agree.
 */
export function whyNotOffered(
  request: { status?: string; clientId?: string; rejectedProviderIds?: string[]; postedAt?: any; createdAt?: any },
  providerId: string,
  now = Date.now(),
): 'own' | 'turnedDown' | 'expired' | null {
  if (request.clientId === providerId) return 'own';
  if ((request.rejectedProviderIds || []).includes(providerId)) return 'turnedDown';
  if (isRequestExpired(request, now)) return 'expired';
  return null;
}

// ---- Charges ----
// The client and the provider agree the job price directly with each other, and the client pays the
// provider directly. The app never asks for, stores or shows that price: Task Molly only tracks its
// own flat charges, one to the client and one to the provider, for each completed job.

/** Task Molly's flat platform fee to the provider for each completed job, in KES. */
export const PROVIDER_FEE_KES = 50;
/** Task Molly's flat service charge to the client for each completed job, in KES. */
export const CLIENT_SERVICE_CHARGE_KES = 45;

/** Whether a task card shows Task Molly's charge: every task except a cancelled one. */
export function showsServiceCharge(request: { status?: string }): boolean {
  return request.status !== 'cancelled';
}

/** What Task Molly charges one side for this task (KES): nothing until the job is completed. */
export function chargeFor(request: { status?: string }, side: 'client' | 'provider'): number {
  if (request.status !== 'completed') return 0;
  return side === 'client' ? CLIENT_SERVICE_CHARGE_KES : PROVIDER_FEE_KES;
}
