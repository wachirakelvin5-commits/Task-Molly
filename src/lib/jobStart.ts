/**
 * A job moves to In progress by itself at its start time. The app works that out from the clock, so
 * nothing has to run on a server; the saved status catches up when the provider marks it complete.
 * No Firebase imports, so unit tests can use this.
 */
import { toDate } from './requestModel';

const CLOCK = /^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/;

/** False for older requests saved without a clear time: their provider still taps Start job. */
export function hasStartTime(job: Record<string, any>): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(job.scheduledDate ?? '') && CLOCK.test(job.scheduledTimeSlot ?? '');
}

/**
 * When an accepted job starts (Nairobi time): its start time, or when the provider took it if that
 * was later. Without a clear time, the end of its day. Null when it has no date, or when the client
 * brings the garments to the shop: that starts when the tailor receives them.
 */
export function jobStartsAt(job: Record<string, any>): number | null {
  if (job.handover === 'drop_off' || !/^\d{4}-\d{2}-\d{2}$/.test(job.scheduledDate ?? '')) return null;
  const clock = String(job.scheduledTimeSlot ?? '').match(CLOCK);
  const hour = clock ? (Number(clock[1]) % 12) + (clock[3] === 'PM' ? 12 : 0) : 23;
  const start = Date.parse(`${job.scheduledDate}T${String(hour).padStart(2, '0')}:${clock ? clock[2] : '59'}:00+03:00`);
  return Math.max(start, toDate(job.acceptedAt)?.getTime() ?? 0);
}

/** The status to show: an accepted job is in progress from its start time. */
export function liveStatus(job: Record<string, any>, now = Date.now()): string {
  const start = job.status === 'assigned' ? jobStartsAt(job) : null;
  return start !== null && now >= start ? 'in-progress' : job.status;
}
