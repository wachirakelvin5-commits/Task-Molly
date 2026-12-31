/** A client's review of the provider after a job. One per job. No Firebase imports, so unit tests can use this. */
export interface Review {
  id: string;
  providerId: string;
  clientId: string;
  serviceType: string;
  /** 1 to 5 stars. */
  rating: number;
  comment?: string;
  createdAt?: any;
}

/** "4.7" and "3 reviews". A provider with none yet is "0.0" and "0 reviews". */
export function reviewSummary(reviews: Pick<Review, 'rating'>[]): { average: string; count: string } {
  const total = reviews.reduce((sum, r) => sum + r.rating, 0);
  return {
    average: (reviews.length ? total / reviews.length : 0).toFixed(1),
    count: `${reviews.length} ${reviews.length === 1 ? 'review' : 'reviews'}`,
  };
}
