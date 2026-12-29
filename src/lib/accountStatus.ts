/**
 * Account status set by the admins (admin site → Accounts, src/pages/AdminAccounts.tsx).
 *
 * - Suspended: `suspended: true` on users/<uid>. The person can still sign in but sees a
 *   "suspended" screen, and firestore.rules refuses their new requests, offers, messages and
 *   profile changes. Reactivating removes the flag.
 * - Closed (deleted): the user record is cut down to a stub with `deleted: true` and no personal
 *   details, and their public profile and verification documents are deleted. The stub stays so
 *   the same Google or phone sign-in can't quietly make a new account. The sign-in record itself
 *   lives in Firebase Authentication and can only be removed there (console, or a server with
 *   the Admin SDK), see admin/README.md.
 *
 * Only the admins can set these fields (firestore.rules → users).
 */

/** Fields on users/<uid> that only an admin may write. Keep in step with firestore.rules. */
export const ADMIN_ONLY_ACCOUNT_FIELDS = [
  'suspended',
  'suspendedAt',
  'suspendedBy',
  'suspendReason',
  'deleted',
  'deletedAt',
  'deletedBy',
  'docsVerifiedAt',
] as const;

export type AccountState = 'active' | 'suspended' | 'closed';

export interface AccountRecord {
  uid: string;
  email?: string;
  phone?: string;
  role?: string;
  displayName?: string;
  photoURL?: string;
  location?: string;
  createdAt?: string;
  services?: string[];
  walletBalance?: number;
  suspended?: boolean;
  suspendedAt?: string;
  suspendedBy?: string;
  suspendReason?: string;
  deleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  /** Set when an admin marks them verified (src/lib/providerCheck.ts). Not the old isVerified, which every account starts with. */
  docsVerifiedAt?: string;
}

export function accountState(user: Pick<AccountRecord, 'suspended' | 'deleted'> | null | undefined): AccountState {
  if (!user) return 'active';
  if (user.deleted === true) return 'closed';
  if (user.suspended === true) return 'suspended';
  return 'active';
}

/** True when the person should be kept out of the app (suspended or closed). */
export function isBlockedAccount(user: Pick<AccountRecord, 'suspended' | 'deleted'> | null | undefined): boolean {
  return accountState(user) !== 'active';
}

/** The fields to write when suspending. */
export function suspendFields(reason: string, by: string, now = new Date()) {
  return {
    suspended: true,
    suspendedAt: now.toISOString(),
    suspendedBy: by.slice(0, 200),
    suspendReason: reason.trim().slice(0, 500) || 'Suspended by Task Molly',
  };
}

/**
 * The whole record left after closing an account: who it was (uid, role) and when it was
 * closed, nothing personal. Written with setDoc, which replaces the record.
 */
export function closedAccountStub(user: AccountRecord, by: string, now = new Date()) {
  return {
    uid: user.uid,
    email: '',
    role: user.role === 'tasker' ? 'tasker' : user.role === 'admin' ? 'admin' : 'client',
    displayName: 'Closed account',
    createdAt: user.createdAt || '',
    deleted: true,
    deletedAt: now.toISOString(),
    deletedBy: by.slice(0, 200),
    suspended: true,
  };
}

/** Task statuses that still involve both people, so an account can't be closed during them. */
export const ACTIVE_TASK_STATUSES = ['accepted', 'assigned', 'in-progress', 'awaiting-confirmation'] as const;

/** Lower-case text match on name, email, phone, location or account ID. */
export function matchesSearch(user: AccountRecord, search: string): boolean {
  const q = search.trim().toLowerCase();
  if (!q) return true;
  const digits = q.replace(/[^0-9]/g, '');
  const phone = (user.phone || '').replace(/[^0-9]/g, '');
  return (
    [user.displayName, user.email, user.location, user.uid].some((v) => (v || '').toLowerCase().includes(q)) ||
    (digits.length >= 3 && phone.includes(digits))
  );
}

export interface VerificationLite {
  uid: string;
  status: string;
}

/** Per provider: how many verifications wait for review, are approved, and are rejected. */
export function verificationCounts(rows: VerificationLite[]) {
  const byUid = new Map<string, { pending: number; verified: number; rejected: number }>();
  for (const r of rows) {
    if (!r?.uid) continue;
    const c = byUid.get(r.uid) || { pending: 0, verified: 0, rejected: 0 };
    if (r.status === 'pending' || r.status === 'verified' || r.status === 'rejected') c[r.status]++;
    byUid.set(r.uid, c);
  }
  return byUid;
}
