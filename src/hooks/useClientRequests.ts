import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { toDate } from '../lib/serviceRequests';
import { getPendingRequest, finalizePendingRequest } from '../lib/pendingRequestService';
import { UserProfile } from '../types';

// One post at a time across the whole app: React can start the effect below twice in a row, and
// two runs reading the same saved request would each post it.
let postingPending = false;

/**
 * The signed-in person's own service requests, newest first and kept live.
 * Also posts a request that was filled in before signing in.
 *
 * Used once, by ClientLayout, so every client page shares one database listener.
 */
export function useClientRequests(user: UserProfile) {
  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // A request filled in before login is posted once the user lands here signed in.
  useEffect(() => {
    if (!user.uid) return;

    const checkAndSync = async () => {
      if (!getPendingRequest() || postingPending) return;
      postingPending = true;
      try {
        await finalizePendingRequest(user);
      } finally {
        postingPending = false;
      }
    };

    checkAndSync();
    const interval = setInterval(checkAndSync, 8000);
    return () => clearInterval(interval);
  }, [user.uid]);

  useEffect(() => {
    if (!user.uid) {
      setLoading(false);
      return;
    }

    if (!auth.currentUser) {
      const timeout = setTimeout(() => setLoading(false), 5000);
      return () => clearTimeout(timeout);
    }

    const q = query(collection(db, 'serviceRequests'), where('clientId', '==', user.uid));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a: any, b: any) => (toDate(b.createdAt)?.getTime() ?? Infinity) - (toDate(a.createdAt)?.getTime() ?? Infinity));
      setRequests(docs);
      setLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, 'serviceRequests');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user.uid]);

  return { requests, loading };
}
