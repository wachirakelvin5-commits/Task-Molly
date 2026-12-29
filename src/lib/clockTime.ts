// 12-hour clock times, typed as "9:30" (or "9", "930", "9.30") with AM or PM chosen beside them.

export type Meridiem = 'AM' | 'PM';

/** "9:30" from what was typed, or null when it isn't a 12-hour clock time. */
export function normalizeClock(typed: string): string | null {
  const match = typed.trim().match(/^(\d{1,2})(?:\s*[:.\s]\s*(\d{2})|(\d{2}))?$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2] ?? match[3] ?? 0);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  return `${hour}:${String(minute).padStart(2, '0')}`;
}

/** "9:30 AM", or null until there is a valid time and AM or PM is chosen. */
export function clockTime(typed: string, meridiem: Meridiem | null): string | null {
  const clock = normalizeClock(typed);
  return clock && meridiem ? `${clock} ${meridiem}` : null;
}

/** True once a request's scheduled time (YYYY-MM-DD and "9:30 AM") has passed. Without a clear time, the whole day counts. */
export function isPastSchedule(request: { scheduledDate?: unknown; scheduledTimeSlot?: unknown }, now = new Date()): boolean {
  const day = String(request.scheduledDate ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!day) return false;
  const clock = String(request.scheduledTimeSlot ?? '').match(/^(\d{1,2}):(\d{2}) (AM|PM)$/);
  const hour = clock ? (Number(clock[1]) % 12) + (clock[3] === 'PM' ? 12 : 0) : 23;
  const minute = clock ? Number(clock[2]) : 59;
  return new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]), hour, minute) < now;
}

/** "2:30 PM" from a saved 24-hour "14:30"; anything else is returned as it is. */
export function to12Hour(time24: string): string {
  const match = time24.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return time24;
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}
