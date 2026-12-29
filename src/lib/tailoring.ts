/**
 * Tailoring & Alterations: what's different from other tasks.
 * No Firebase imports, so this can be used from unit tests.
 *
 *   Client posts: garments listed in the description (notepad) + how garments travel (handover).
 *   Tailor accepts: price + ready-by date.
 *   Tailor taps "Garments received" (assigned → in-progress); the client confirms they handed them over.
 *   While in progress the tailor can book a fitting (date and time).
 *   Tailor taps "Ready" (in-progress → awaiting-confirmation); the client signs off once the
 *   garments are back and they're happy.
 *
 * firestore.rules enforces the same fields and steps (search for "Tailoring").
 */

import { to12Hour } from './clockTime';
import type { ServiceCategory } from './requestModel';

export const TAILORING_CATEGORY: ServiceCategory = 'Tailoring & Alterations';

export type Handover = 'drop_off' | 'collect' | 'home_visit';

export const HANDOVER_OPTIONS: { id: Handover; label: string; hint: string }[] = [
  { id: 'drop_off', label: "I'll drop them off", hint: "You'll take the garments to the tailor's shop. The date and time below are when you'll drop them off." },
  { id: 'collect', label: 'Tailor collects', hint: 'The tailor picks the garments up from your location at the date and time below, and brings them back.' },
  { id: 'home_visit', label: 'Home visit', hint: 'The tailor works on the garments at your location at the date and time below.' },
];

export const HANDOVER_LABELS: Record<Handover, string> = {
  drop_off: 'Client drops off at the shop',
  collect: 'Tailor collects and returns',
  home_visit: 'Home visit',
};

export function isTailoring(request: { serviceCategory?: unknown }): boolean {
  return request.serviceCategory === TAILORING_CATEGORY;
}

export function isHandover(value: unknown): value is Handover {
  return value === 'drop_off' || value === 'collect' || value === 'home_visit';
}

const DATE_RE = /^20\d{2}-[01]\d-[0-3]\d$/;
const DATE_TIME_RE = /^20\d{2}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d$/;

/** A ready-by date as typed in a date box (YYYY-MM-DD), today or later. */
export function isValidReadyBy(value: unknown, today: string): boolean {
  return typeof value === 'string' && DATE_RE.test(value) && value >= today;
}

/** A fitting time as typed in a date-and-time box (YYYY-MM-DDTHH:MM). */
export function isValidFittingAt(value: unknown): boolean {
  return typeof value === 'string' && DATE_TIME_RE.test(value);
}

/** "Fri 5 Dec" from YYYY-MM-DD, or the raw value if it can't be read. */
export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return isNaN(date.getTime()) ? isoDate : date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "Fri 5 Dec, 2:30 PM" from YYYY-MM-DDTHH:MM. */
export function formatFitting(value: string): string {
  const [day, time] = value.split('T');
  return time ? `${formatDay(day)}, ${to12Hour(time)}` : formatDay(day);
}

/** One line for request cards: how garments travel, when they're due, and any fitting. */
export function tailoringSummary(request: { handover?: unknown; readyBy?: unknown; fittingAt?: unknown }): string[] {
  const lines: string[] = [];
  if (isHandover(request.handover)) lines.push(HANDOVER_LABELS[request.handover]);
  if (typeof request.readyBy === 'string' && request.readyBy) lines.push(`Ready by ${formatDay(request.readyBy)}`);
  if (typeof request.fittingAt === 'string' && request.fittingAt) lines.push(`Fitting ${formatFitting(request.fittingAt)}`);
  return lines;
}
