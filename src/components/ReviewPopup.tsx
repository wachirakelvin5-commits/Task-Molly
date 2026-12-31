import { useState, type FormEvent } from 'react';
import { Star } from 'lucide-react';
import { toast } from 'sonner';
import { rememberAsked, saveReview } from '../lib/reviews';

const WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** Asks the client to review the provider, once, right after they pay the job's service charge. */
export default function ReviewPopup({ job, clientId, onClose }: {
  job: Record<string, any>;
  clientId: string;
  onClose: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const name = job.providerName || 'your provider';

  const close = () => {
    rememberAsked(job.id);
    onClose();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) {
      toast.error('Tap a star to rate your provider');
      return;
    }
    setBusy(true);
    try {
      await saveReview(job, clientId, rating, comment);
      toast.success('Thank you for your review!');
      close();
    } catch (err) {
      console.error('Could not save the review:', err);
      toast.error('Could not send your review. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-rich-black/70 flex items-center justify-center p-3">
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="review-title" className="w-full max-w-sm max-h-[96dvh] overflow-y-auto bg-white rounded-[2rem] border border-warm-gray shadow-2xl p-6 flex flex-col gap-4">
        <div className="text-center">
          <h2 id="review-title" className="text-base font-black text-rich-black break-words">How was {name}?</h2>
          <p className="mt-0.5 text-xs text-rich-black/60">{job.serviceType}</p>
        </div>
        <div className="text-center">
          <div className="flex justify-center gap-1 text-accent-gold">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`} aria-pressed={rating === n} className="p-1.5 active:scale-90 transition-transform cursor-pointer">
                <Star size={34} fill={n <= rating ? 'currentColor' : 'none'} />
              </button>
            ))}
          </div>
          <p className="mt-1 h-4 text-xs font-bold text-rich-black/70">{WORDS[rating]}</p>
        </div>
        <label className="flex flex-col gap-1 text-xs font-bold text-rich-black/70">
          Your review (optional)
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Your provider will see this"
            className="w-full resize-none bg-primary-bg border border-warm-gray rounded-2xl py-2.5 px-4 text-sm font-normal text-rich-black focus:outline-none focus:border-accent-gold"
          />
        </label>
        <button type="submit" disabled={busy} className="w-full bg-rich-black text-white py-3.5 rounded-full text-xs font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer">
          {busy ? 'Sending…' : 'Send review'}
        </button>
        <button type="button" onClick={close} disabled={busy} className="text-xs font-bold text-rich-black/60 underline cursor-pointer">Not now</button>
      </form>
    </div>
  );
}
