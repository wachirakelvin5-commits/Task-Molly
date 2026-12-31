import { collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import type { Review } from './reviewSummary';
import { toDate } from './requestModel';

/** One record per job, with the job's id, so a job can be reviewed once. Rules: match /reviews. */
export const REVIEWS = 'reviews';

const askedKey = (jobId: string) => `taskmolly_review_asked_${jobId}`;

/**
 * Whether to ask this client to review the job: only once, whatever they answer. False when the
 * check fails too (e.g. the rules for reviews aren't published yet), so nobody gets a form that can't be sent.
 */
export async function shouldAskForReview(job: Record<string, any>): Promise<boolean> {
  if (!job.providerId) return false;
  try {
    if (localStorage.getItem(askedKey(job.id))) return false;
  } catch { /* storage unavailable: the saved review still stops a second one */ }
  try {
    return !(await getDoc(doc(db, REVIEWS, job.id))).exists();
  } catch (err) {
    console.warn('Could not check for a review:', err);
    return false;
  }
}

export function rememberAsked(jobId: string) {
  try { localStorage.setItem(askedKey(jobId), '1'); } catch { /* storage unavailable */ }
}

export function saveReview(job: Record<string, any>, clientId: string, rating: number, comment: string) {
  const text = comment.trim().slice(0, 500);
  return setDoc(doc(db, REVIEWS, job.id), {
    providerId: job.providerId,
    clientId,
    serviceType: job.serviceType,
    rating,
    ...(text ? { comment: text } : {}),
    createdAt: serverTimestamp(),
  });
}

/** Follows a provider's reviews, newest first. */
export function watchReviews(providerId: string, onChange: (reviews: Review[]) => void): () => void {
  return onSnapshot(
    query(collection(db, REVIEWS), where('providerId', '==', providerId)),
    (snap) => onChange(snap.docs
      .map((d) => ({ ...d.data(), id: d.id }) as Review)
      .sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0))),
    (err) => console.warn('Could not load reviews:', err),
  );
}
