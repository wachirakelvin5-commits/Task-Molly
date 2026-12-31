import { Star } from 'lucide-react';

/** A rating shown as five stars. */
export default function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <span role="img" aria-label={`${rating} out of 5 stars`} className="inline-flex text-accent-gold">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} fill={n <= rating ? 'currentColor' : 'none'} />)}
    </span>
  );
}
