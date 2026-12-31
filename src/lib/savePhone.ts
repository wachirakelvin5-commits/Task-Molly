import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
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

/** Saves a tidied number (phoneNumber.ts) to the profile, then to open jobs. Throws if the profile can't be saved. */
export async function savePhone(user: Pick<UserProfile, 'uid' | 'role'>, phone: string): Promise<boolean> {
  await updateDoc(doc(db, 'users', user.uid), { phone });
  return updatePhoneOnJobs(user, phone);
}
