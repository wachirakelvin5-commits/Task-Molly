import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { CONTACT_PATH, RequestContact, mayReadContact, splitContact } from '../lib/requestContact';

// One read per request while the app is open: the details don't change once posted.
const loaded = new Map<string, Promise<RequestContact | null>>();

function loadContact(requestId: string, uid: string): Promise<RequestContact | null> {
  const key = `${uid}/${requestId}`;
  const known = loaded.get(key);
  if (known) return known;
  const loading = getDoc(doc(db, 'serviceRequests', requestId, ...CONTACT_PATH)).then((snap) =>
    snap.exists() ? (snap.data() as RequestContact) : null,
  );
  loaded.set(key, loading);
  loading.catch(() => loaded.delete(key)); // Try again next time it is shown.
  return loading;
}

/** The client's own contact details for one of their requests, or null when there are none. */
export async function fetchOwnContact(request: Record<string, any>): Promise<RequestContact | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  return (await loadContact(request.id, uid)) || splitContact(request).contact;
}

/**
 * The client's phone number and exact address, when the signed-in person may see them: the client
 * themselves, or the provider once the client has confirmed them. Null for everyone else.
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
    if (!allowed || older || !request?.id) return;
    let stale = false;
    loadContact(request.id, uid)
      .then((found) => !stale && setContact(found))
      .catch((err) => console.warn('Could not load the contact details:', err));
    return () => { stale = true; };
  }, [request?.id, uid, allowed, !!older]);

  return older || contact;
}
