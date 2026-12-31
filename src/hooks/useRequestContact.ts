import { useEffect, useState } from 'react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { CONTACT_PATH, RequestContact, mayReadContact, splitContact } from '../lib/requestContact';

/** The client's own contact details for one of their requests, or null when there are none. */
export async function fetchOwnContact(request: Record<string, any>): Promise<RequestContact | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const saved = await getDoc(doc(db, 'serviceRequests', request.id, ...CONTACT_PATH));
  return (saved.data() as RequestContact | undefined) || splitContact(request).contact;
}

/**
 * The client's phone number and exact address, when the signed-in person may see them: the client
 * themselves, or the provider who took the job. Null for everyone else. Stays up to date while it
 * is shown, so a number that is added or corrected appears without reopening the app.
 */
export function useRequestContact(request: Record<string, any> | null): RequestContact | null {
  const [contact, setContact] = useState<RequestContact | null>(null);
  const uid = auth.currentUser?.uid;
  // createdAt is empty until the server has saved a new request; asking before then is refused.
  const allowed = !!request?.createdAt && !!uid && mayReadContact(request, uid);
  // Requests posted before the private record existed still carry the details themselves.
  const older = allowed && ('clientPhone' in request || 'specificAddress' in request) ? splitContact(request).contact : null;

  useEffect(() => {
    setContact(null);
    if (!allowed || !request?.id) return;
    let stop = () => {};
    let retry: ReturnType<typeof setTimeout> | undefined;
    const listen = (triesLeft: number) => {
      stop = onSnapshot(
        doc(db, 'serviceRequests', request.id, ...CONTACT_PATH),
        (snap) => setContact(snap.exists() ? (snap.data() as RequestContact) : null),
        (err) => {
          // Just after accepting, this can be asked for before the acceptance has been saved.
          if (triesLeft > 0) retry = setTimeout(() => listen(triesLeft - 1), 2000);
          else console.warn('Could not load the contact details:', err);
        },
      );
    };
    listen(2);
    return () => { clearTimeout(retry); stop(); };
  }, [request?.id, uid, allowed]);

  return older || contact ? { ...older, ...contact } : null;
}
