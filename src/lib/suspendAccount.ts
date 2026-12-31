import { doc, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { suspendFields, type AccountRecord } from './accountStatus';
import { PROVIDER_PROFILES } from './providerProfile';

/** Suspends an account (admins only) and returns what was saved on it. */
export async function suspendAccount(user: Pick<AccountRecord, 'uid' | 'role'>, reason: string) {
  const fields = suspendFields(reason, auth.currentUser?.email || 'admin');
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', user.uid), fields);
  // Take a provider out of what clients can see until they're reactivated.
  if (user.role === 'tasker') batch.delete(doc(db, PROVIDER_PROFILES, user.uid));
  await batch.commit();
  return fields;
}
