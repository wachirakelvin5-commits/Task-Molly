import type { ServiceVerification } from '../types';

/**
 * Where a service stands for a provider.
 * - active: approved, and its category is on their record, so clients' requests reach them.
 * - review: waiting for an admin.
 * - resend: marked approved, but the category isn't on their record. Approvals from before admins
 *   reviewed documents (November 2026) are like this. No requests reach them until they send the
 *   documents again and an admin approves.
 * - none: not applied for, or turned down.
 */
export type ServiceStanding = 'active' | 'review' | 'resend' | 'none';

export function serviceStanding(
  verification: Pick<ServiceVerification, 'status'> | undefined,
  category: string | undefined,
  grantedCategories: string[],
): ServiceStanding {
  if (verification?.status === 'pending') return 'review';
  if (verification?.status !== 'verified') return 'none';
  return category && grantedCategories.includes(category) ? 'active' : 'resend';
}
