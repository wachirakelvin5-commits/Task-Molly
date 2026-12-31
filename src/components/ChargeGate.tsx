import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../firebase';
import { CHARGE_PAYMENTS } from '../lib/chargePayments';
import { HELD_MESSAGE, PROVIDER_JOB_STATUSES, isHeld, unpaidCharges, type ChargePayment, type Side } from '../lib/serviceCharge';
import { useNow } from '../hooks/useNow';
import type { UserProfile } from '../types';
import PayChargePopup from './PayChargePopup';
import ReviewPopup from './ReviewPopup';
import { shouldAskForReview } from '../lib/reviews';

/** Keeps a signed-in client or provider on an unfinished job, then on its service charge (src/lib/serviceCharge.ts). */
export default function ChargeGate({ user }: { user: UserProfile }) {
  if (user.role !== 'client' && user.role !== 'tasker') return null;
  return <Gate key={user.uid} uid={user.uid} side={user.role === 'tasker' ? 'provider' : 'client'} />;
}

function Gate({ uid, side }: { uid: string; side: Side; key?: string }) {
  const { pathname } = useLocation();
  const [now] = useNow();
  const [jobs, setJobs] = useState<Record<string, any>[]>([]);
  // null = not known (still loading, or the rules for this list aren't published yet): nobody is asked to pay.
  const [payments, setPayments] = useState<ChargePayment[] | null>(null);

  // The job the client has just paid for: asked once to review its provider.
  const [toReview, setToReview] = useState<Record<string, any> | null>(null);

  // The same list the tasks page follows, so having both open costs no extra reads.
  useEffect(() => onSnapshot(
    side === 'client'
      ? query(collection(db, 'serviceRequests'), where('clientId', '==', uid))
      : query(collection(db, 'serviceRequests'), where('providerId', '==', uid), where('status', 'in', PROVIDER_JOB_STATUSES)),
    (snap) => setJobs(snap.docs.map((d) => ({ ...d.data({ serverTimestamps: 'estimate' }), id: d.id }))),
    (err) => console.error('Could not check for unfinished jobs:', err),
  ), [uid, side]);

  useEffect(() => {
    let loaded = false;
    return onSnapshot(
      query(collection(db, CHARGE_PAYMENTS), where('payerId', '==', uid)),
      { includeMetadataChanges: true },
      (snap) => {
        // An offline phone first reports an empty list: wait for the real one before asking anyone to pay.
        if (!loaded && snap.metadata.fromCache) return;
        loaded = true;
        setPayments(snap.docs
          .filter((d) => !d.metadata.hasPendingWrites)
          .map((d) => ({ ...d.data(), code: d.id }) as ChargePayment));
      },
      (err) => { console.error('Could not load service charge payments:', err); setPayments(null); },
    );
  }, [uid]);

  const home = side === 'client' ? '/tasks' : '/provider-services';
  const unpaid = payments ? unpaidCharges(jobs, payments, side) : [];
  const sendBack = unpaid.length === 0 && pathname !== home && jobs.some((j) => isHeld(j, side, now));
  useEffect(() => {
    if (sendBack) toast.error(HELD_MESSAGE[side], { id: 'held' });
  }, [sendBack, side]);

  if (toReview) return <ReviewPopup job={toReview} clientId={uid} onClose={() => setToReview(null)} />;
  if (unpaid.length > 0) {
    const charge = unpaid[0];
    const onPaid = async () => {
      if (side === 'client' && (await shouldAskForReview(charge.job))) setToReview(charge.job);
    };
    return <PayChargePopup key={charge.job.id} charge={charge} side={side} payerId={uid} count={unpaid.length} onPaid={onPaid} />;
  }
  return sendBack ? <Navigate to={home} replace /> : null;
}
