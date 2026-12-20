// How a provider's jobs are picked, counted and moved forward on the Home and Jobs pages.

import { providerTakeHome, toDate } from './requestModel';
import { isTailoring } from './tailoring';

export const ACTIVE_STATUSES = ['accepted', 'assigned', 'in-progress', 'awaiting-confirmation'];
export const HISTORY_STATUSES = ['completed', 'cancelled'];

type Job = Record<string, any>;

/** Order on Home: work under way, then confirmed jobs, then offers the client hasn't confirmed yet. */
const NEXT_RANK: Record<string, number> = { 'in-progress': 0, assigned: 1, accepted: 2 };

/** Minutes after midnight at the start of a slot like "8:00 AM - 10:00 AM"; unknown times sort last. */
export function slotStart(slot: unknown): number {
  const match = typeof slot === 'string' ? slot.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i) : null;
  if (!match) return 24 * 60;
  const hour = (Number(match[1]) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return hour * 60 + Number(match[2] || 0);
}

/** The job to show first on Home, or null when nothing is waiting for the provider or the client's yes. */
export function nextJob<T extends Job>(jobs: T[]): T | null {
  // Dates are YYYY-MM-DD, so they sort as text. Jobs without one come after those with one.
  const day = (job: T) => (typeof job.scheduledDate === 'string' && job.scheduledDate) || '9999';
  return (
    jobs
      .filter((job) => job.status in NEXT_RANK)
      .sort(
        (a, b) =>
          NEXT_RANK[a.status] - NEXT_RANK[b.status] ||
          day(a).localeCompare(day(b)) ||
          slotStart(a.scheduledTimeSlot) - slotStart(b.scheduledTimeSlot),
      )[0] || null
  );
}

/** Confirmed or started jobs booked for `today` (YYYY-MM-DD). */
export function countJobsOn(jobs: Job[], today: string): number {
  return jobs.filter((job) => ['assigned', 'in-progress'].includes(job.status) && job.scheduledDate === today).length;
}

/** What the provider kept from jobs signed off in the same calendar month as `now`. */
export function earnedInMonth(jobs: Job[], now: Date): { total: number; count: number } {
  const done = jobs.filter((job) => {
    const at = job.status === 'completed' ? toDate(job.completedAt) : null;
    return !!at && at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth();
  });
  return { total: done.reduce((sum, job) => sum + (providerTakeHome(job) ?? 0), 0), count: done.length };
}

export interface JobStep {
  kind: 'start' | 'complete';
  label: string;
  success: string;
}

/** The provider's next step on a job, or null while it waits on the client. */
export function jobStep(job: Job): JobStep | null {
  const tailoring = isTailoring(job);
  if (job.status === 'assigned') {
    return tailoring
      ? { kind: 'start', label: 'Garments received', success: 'Garments received – the client will confirm the handover' }
      : { kind: 'start', label: 'Start job', success: 'Job started' };
  }
  if (job.status === 'in-progress') {
    return tailoring
      ? { kind: 'complete', label: 'Garments ready', success: 'Marked as ready – waiting for the client to sign off' }
      : { kind: 'complete', label: 'Mark job complete', success: 'Marked as done – waiting for client sign-off' };
  }
  return null;
}

/** When a job is, in short: "Today, 02:00 PM - 05:00 PM". Falls back to the request's own wording. */
export function jobWhen(job: Job, today: string): string {
  const hours = typeof job.scheduledTimeSlot === 'string' ? job.scheduledTimeSlot.match(/\(([^)]+)\)/)?.[1] : undefined;
  if (job.scheduledDate === today && hours) return `Today, ${hours}`;
  return job.scheduledTime || job.urgency || 'Time to be agreed';
}
