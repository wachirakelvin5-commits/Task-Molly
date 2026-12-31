// Times on the 12-hour clock, saved as "9:00 AM".

/** Every hour of the day, midnight first: "12:00 AM", "1:00 AM" … "11:00 PM". */
export const HOURS_OF_DAY = Array.from({ length: 24 }, (_, h) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`);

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
