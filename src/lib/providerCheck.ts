// "Mark as verified" on the admin site: records what an admin checked about a provider, and locks
// that provider's documents. Approving a service (AdminVerifications) stays a separate step.
import {
  Bytes, collection, deleteDoc, deleteField, doc, getCountFromServer, getDoc, getDocs, query, runTransaction,
  setDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { ServiceVerification } from '../types';
import { VERIFICATIONS } from './verificationService';
import { createLock, lockData, openLock, unlockData, type LockSettings, type OpenLock } from './documentLock';

/** What was checked, one record per provider. Admins only (firestore.rules). */
export const PROVIDER_CHECKS = 'providerChecks';
const settingsRef = () => doc(db, 'adminSettings', 'documentLock');
const olderRef = (uid: string) => doc(db, PROVIDER_CHECKS, uid, 'files', 'older');

export const CHECK_OPTIONS = [
  { id: 'national_id', label: 'ID number and name match the official record' },
  { id: 'photo', label: 'Selfie matches the ID photo' },
  { id: 'certificate', label: 'Permit or certificate is genuine' },
  { id: 'police_clearance', label: 'Police clearance (good conduct) seen' },
] as const;
export type CheckId = (typeof CHECK_OPTIONS)[number]['id'];

export interface CheckForm {
  checks: CheckId[];
  /** Receipt or report number from the checking service. */
  reference: string;
  fee: 'paid' | 'not_paid' | '';
  feeCode: string;
}

export interface ProviderCheckRecord extends CheckForm {
  uid: string;
  at: string;
  by: string;
  removedAt?: string;
}

/** What is still missing from the form, or null when it can be saved. */
export function checkFormProblem(f: CheckForm): string | null {
  if (!f.checks.includes('national_id') || !f.checks.includes('photo')) {
    return 'Tick the ID and selfie checks. Both are needed to mark someone as verified.';
  }
  if (!f.reference.trim()) return 'Enter the reference number of the ID check.';
  if (!f.fee) return 'Say whether the verification fee was paid.';
  if (f.fee === 'paid' && !/^[A-Z0-9]{10}$/.test(f.feeCode.trim().toUpperCase())) {
    return 'Enter the 10-character M-Pesa code for the fee.';
  }
  return null;
}

export type Documents = Pick<ServiceVerification, 'selfie' | 'idDocument' | 'credential'>;
const hasFiles = (v: any) => !!(v?.selfie || v?.idDocument || v?.credential);

/** Reviewed records whose documents aren't locked yet. One waiting for review stays readable. */
export const needsLocking = (v: any) => v.status !== 'pending' && !v.locked && hasFiles(v);

export async function loadLockSettings(): Promise<LockSettings | null> {
  const snap = await getDoc(settingsRef());
  return snap.exists() ? (snap.data() as LockSettings) : null;
}

/** Opens the lock, or sets the passphrase the first time (`settings` null). */
export async function openOrCreateLock(passphrase: string, settings: LockSettings | null): Promise<OpenLock> {
  if (settings) return openLock(passphrase, settings);
  const made = await createLock(passphrase);
  // The rules let this record be created but never replaced, so a second passphrase can't slip in.
  await setDoc(settingsRef(), made.settings);
  return made.lock;
}

export async function countCompletedTasks(uid: string): Promise<number> {
  const snap = await getCountFromServer(
    query(collection(db, 'serviceRequests'), where('providerId', '==', uid), where('status', '==', 'completed')),
  );
  return snap.data().count;
}

export async function markVerified(uid: string, form: CheckForm, by: string): Promise<void> {
  const at = new Date().toISOString();
  const batch = writeBatch(db);
  batch.set(doc(db, PROVIDER_CHECKS, uid), {
    uid, at, by,
    checks: form.checks,
    reference: form.reference.trim().slice(0, 100),
    fee: form.fee,
    feeCode: form.fee === 'paid' ? form.feeCode.trim().toUpperCase() : '',
  });
  batch.update(doc(db, 'users', uid), { docsVerifiedAt: at });
  await batch.commit();
}

/** Takes the mark away. What was checked stays on record, and the documents stay locked. */
export async function removeVerified(uid: string, by: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, PROVIDER_CHECKS, uid), { removedAt: new Date().toISOString(), removedBy: by });
  batch.update(doc(db, 'users', uid), { docsVerifiedAt: deleteField() });
  await batch.commit();
}

/** Locks every reviewed document a provider sent. Safe to run again if it stops part way. */
export async function lockProviderDocuments(uid: string, lock: OpenLock): Promise<void> {
  const mine = await getDocs(query(collection(db, VERIFICATIONS), where('uid', '==', uid)));
  for (const d of mine.docs) {
    if (!needsLocking(d.data())) continue;
    // Read again inside the transaction, so documents sent a moment ago are never overwritten.
    await runTransaction(db, async (tx) => {
      const now = (await tx.get(d.ref)).data();
      if (!now || !needsLocking(now)) return;
      const { selfie = null, idDocument = null, credential = null } = now;
      const locked = await lockData(lock, d.id, { selfie, idDocument, credential });
      tx.update(d.ref, {
        locked: { ...locked, data: Bytes.fromUint8Array(locked.data) },
        lockedAt: new Date().toISOString(),
        selfie: null, idDocument: null, credential: null,
      });
    });
  }

  // Providers from before November 2026 also have copies on their own account record.
  await runTransaction(db, async (tx) => {
    const userRef = doc(db, 'users', uid);
    const old: Record<string, any> = (await tx.get(userRef)).data()?.serviceVerifications || {};
    const files = Object.entries(old).filter(([, v]) => hasFiles(v));
    if (!files.length) return;
    // Never replace copies that were already put away.
    if ((await tx.get(olderRef(uid))).exists()) throw new Error('Older documents are already locked for this provider.');
    const locked = await lockData(lock, `${uid}/older`, Object.fromEntries(files));
    tx.set(olderRef(uid), { locked: { ...locked, data: Bytes.fromUint8Array(locked.data) }, lockedAt: new Date().toISOString() });
    tx.update(userRef, {
      serviceVerifications: Object.fromEntries(
        Object.entries(old).map(([id, v]) => [id, { ...v, selfie: null, idDocument: null, credential: null }]),
      ),
    });
  });
}

const stored = (l: any) => ({ ...l, data: (l.data as Bytes).toUint8Array() });

export const unlockDocuments = (lock: OpenLock, recordId: string, locked: any) =>
  unlockData<Documents>(lock, recordId, stored(locked));

/** Copies that were on the provider's account record, by service, or null when there were none. */
export async function unlockOlderDocuments(lock: OpenLock, uid: string): Promise<Record<string, ServiceVerification> | null> {
  const snap = await getDoc(olderRef(uid));
  return snap.exists() ? unlockData(lock, `${uid}/older`, stored(snap.data().locked)) : null;
}

/** For closing an account: removes the check record and any older locked copies. */
export async function deleteProviderCheck(uid: string): Promise<void> {
  await deleteDoc(olderRef(uid));
  await deleteDoc(doc(db, PROVIDER_CHECKS, uid));
}
