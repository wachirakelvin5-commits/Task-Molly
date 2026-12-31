import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { CONTACT_PATH } from './requestContact';
import type { UserProfile } from '../types';

/**
 * Puts the number on the person's profile on the jobs they have open, so the other side sees a
 * corrected one too. Call it after the profile is saved: the rules check they match.
 * Returns false when a job couldn't be updated.
 */
export async function updatePhoneOnJobs(user: Pick<UserProfile, 'uid' | 'role'>, phone: string): Promise<boolean> {
  const provider = user.role === 'tasker';
  const statuses = ['assigned', 'in-progress', 'awaiting-confirmation', ...(provider ? [] : ['pending', 'accepted'])];
  try {
    const mine = await getDocs(query(collection(db, 'serviceRequests'), where(provider ? 'providerId' : 'clientId', '==', user.uid)));
    const results = await Promise.allSettled(mine.docs.filter((d) => statuses.includes(d.data().status)).map((d) =>
      provider
        ? updateDoc(d.ref, { providerPhone: phone, updatedAt: serverTimestamp() })
        : setDoc(doc(db, 'serviceRequests', d.id, ...CONTACT_PATH), { clientPhone: phone }, { merge: true }),
    ));
    results.forEach((r) => r.status === 'rejected' && console.warn('Could not update the number on a job:', r.reason));
    return results.every((r) => r.status === 'fulfilled');
  } catch (err) {
    console.warn('Could not update the number on open jobs:', err);
    return false;
  }
}

/** Jobs that could still lack this person's number. A client's is in a private record, so only reading that tells. */
export function needsPhoneCheck(user: Pick<UserProfile, 'uid' | 'role'>, job: Record<string, any>): boolean {
  if (!['assigned', 'in-progress', 'awaiting-confirmation'].includes(job.status)) return false;
  return user.role === 'tasker' ? job.providerId === user.uid && !job.providerPhone : job.clientId === user.uid && !job.clientPhone;
}

/** Adds the profile's number to one job that has none. Leaves any number already there. */
export async function fillMissingPhone(user: Pick<UserProfile, 'uid' | 'role'>, jobId: string): Promise<void> {
  const contactRef = doc(db, 'serviceRequests', jobId, ...CONTACT_PATH);
  if (user.role !== 'tasker' && (await getDoc(contactRef)).data()?.clientPhone) return;
  // Read fresh: it may have been changed on another phone since this app was opened.
  const phone = String((await getDoc(doc(db, 'users', user.uid))).data()?.phone || '');
  if (!phone || phone.length > 40) return;
  if (user.role === 'tasker') await updateDoc(doc(db, 'serviceRequests', jobId), { providerPhone: phone, updatedAt: serverTimestamp() });
  else await setDoc(contactRef, { clientPhone: phone }, { merge: true });
}

/** Saves a tidied number (phoneNumber.ts) to the profile, then to open jobs. Throws if the profile can't be saved. */
export async function savePhone(user: Pick<UserProfile, 'uid' | 'role'>, phone: string): Promise<boolean> {
  await updateDoc(doc(db, 'users', user.uid), { phone });
  return updatePhoneOnJobs(user, phone);
}
