import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Star, X } from 'lucide-react';
import { watchReviews } from '../lib/reviews';
import { reviewSummary, type Review } from '../lib/reviewSummary';
import { toDate } from '../lib/requestModel';
import Stars from './Stars';

/** The provider's own rating on their dashboard. Tapping it lists the reviews. */
export default function ProviderRating({ uid }: { uid: string }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => (uid ? watchReviews(uid, setReviews) : undefined), [uid]);
  const { average, count } = reviewSummary(reviews);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={reviews.length === 0}
        aria-label={`Your rating: ${average} from ${count}`}
        className="mx-auto flex items-center justify-center gap-1.5 text-accent-gold mt-1 cursor-pointer disabled:cursor-default"
      >
        <Star size={14} fill={reviews.length ? 'currentColor' : 'none'} />
        <span className="text-xs font-bold text-rich-black">{average}</span>
        <span className={`text-[10px] text-rich-black/60 font-semibold ${reviews.length ? 'underline' : ''}`}>({count})</span>
      </button>

      {/* On the page body, so the dashboard's own layers can't cover it */}
      {open && createPortal(
        <div className="fixed inset-0 z-[100] bg-rich-black/60 flex items-center justify-center p-4 text-left" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="my-reviews-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm max-h-[85dvh] bg-white rounded-[2rem] border border-warm-gray shadow-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 id="my-reviews-title" className="text-base font-black text-rich-black">Your reviews: {average}</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="p-1 text-rich-black/50 hover:text-rich-black cursor-pointer"><X size={20} /></button>
            </div>
            <ul className="overflow-y-auto flex flex-col gap-2">
              {reviews.map((r) => (
                <li key={r.id} className="rounded-2xl border border-warm-gray bg-primary-bg p-3">
                  <div className="flex items-center justify-between gap-2">
                    <Stars rating={r.rating} />
                    <span className="text-[10px] text-rich-black/50">{toDate(r.createdAt)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-rich-black/70">{r.serviceType}</p>
                  {r.comment && <p className="mt-1 text-sm text-rich-black whitespace-pre-line break-words">{r.comment}</p>}
                </li>
              ))}
            </ul>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
