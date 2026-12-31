/**
 * Task Molly's service charge while there is no M-Pesa prompt (Daraja STK): people send the money
 * themselves and enter the code from their M-Pesa message, which an admin checks later.
 * No Firebase imports, so this can be used from unit tests.
 *
 * Nobody gets past an unfinished job or an unpaid charge (src/components/ChargeGate.tsx):
 *   - a provider is held on a job from the day after it was due, until they mark it complete;
 *   - a client is held on a job marked complete, until they confirm it;
 *   - both are then held on the pay pop-up until they enter a payment code.
 */
import { CLIENT_SERVICE_CHARGE_KES, PROVIDER_FEE_KES, toDate } from './requestModel';
import { isTailoring } from './tailoring';

export type Side = 'client' | 'provider';

export const PAY_TO_NUMBER = '0706220959';
export const PAY_TO_NAME = 'Moreen Mwangi';

/** Jobs finished before this are never charged: when the charge went live, 31 December 2026, 10:04 pm in Nairobi. */
export const CHARGES_START = Date.parse('2026-12-31T22:04:00+03:00');

export const amountFor = (side: Side) => (side === 'client' ? CLIENT_SERVICE_CHARGE_KES : PROVIDER_FEE_KES);

export const HELD_MESSAGE: Record<Side, string> = {
  client: 'Confirm completion to continue.',
  provider: 'Mark job complete to continue.',
};

/** Every job a provider has taken. The tasks page and the gate list the same ones, so they share the reads. */
export const PROVIDER_JOB_STATUSES = ['accepted', 'assigned', 'in-progress', 'awaiting-confirmation', 'completed', 'cancelled'];

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
export const nairobiDay = (ms: number) => new Date(ms + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** The last day of the job (YYYY-MM-DD), or null when nothing says when it is. */
export function dueDay(job: Record<string, any>): string | null {
  const accepted = toDate(job.acceptedAt);
  const acceptedDay = accepted ? nairobiDay(accepted.getTime()) : null;
  let day = ISO_DAY.test(job.scheduledDate ?? '') ? (job.scheduledDate as string) : null;
  if (isTailoring(job) && ISO_DAY.test(job.readyBy ?? '')) day = job.readyBy;
  else if (day && job.durationMonths > 0) {
    const [y, m, d] = day.split('-').map(Number);
    day = new Date(Date.UTC(y, m - 1 + job.durationMonths, d)).toISOString().slice(0, 10);
  }
  // Taken after its own date (e.g. just past midnight): the day it was taken counts.
  if (!day || (acceptedDay && acceptedDay > day)) return acceptedDay;
  return day;
}

/** Under way, and the day it was due has passed (Nairobi time). */
export function isOverdue(job: Record<string, any>, now = Date.now()): boolean {
  if (job.status !== 'assigned' && job.status !== 'in-progress') return false;
  const day = dueDay(job);
  return !!day && nairobiDay(now) > day;
}

/** This person can't use the rest of the app until they finish this job. */
export function isHeld(job: Record<string, any>, side: Side, now = Date.now()): boolean {
  return side === 'client' ? job.status === 'awaiting-confirmation' : isOverdue(job, now);
}

/** The client can close this overdue job themselves, because the provider never marked it complete. */
export function canCloseForProvider(job: Record<string, any>, now = Date.now()): boolean {
  return isOverdue(job, now) && ISO_DAY.test(job.scheduledDate ?? '');
}

/** This side owes a charge for the job: the provider once they mark it complete, the client once they confirm. */
export function owesCharge(job: Record<string, any>, side: Side): boolean {
  if (job.status !== 'completed' && !(side === 'provider' && job.status === 'awaiting-confirmation')) return false;
  const finished = Math.max(toDate(job.completedAt)?.getTime() ?? 0, toDate(job.providerCompletedAt)?.getTime() ?? 0);
  return finished >= CHARGES_START;
}

export interface ChargePayment {
  /** The M-Pesa code, which is also the record's id, so the same code can't be used twice. */
  code: string;
  requestId: string;
  side: Side;
  payerId: string;
  amount: number;
  status: 'submitted' | 'received' | 'not_found';
  createdAt?: any;
  checkedAt?: any;
  checkedBy?: string;
}

export interface UnpaidCharge {
  job: Record<string, any>;
  /** A code entered for this job that an admin couldn't find. */
  rejectedCode?: string;
}

/** Jobs this person still has to pay for, oldest first. */
export function unpaidCharges(jobs: Record<string, any>[], payments: ChargePayment[], side: Side): UnpaidCharge[] {
  const when = (j: Record<string, any>) => toDate(j.completedAt ?? j.providerCompletedAt)?.getTime() ?? 0;
  return jobs
    .filter((j) => owesCharge(j, side))
    .filter((j) => !payments.some((p) => p.requestId === j.id && p.side === side && p.status !== 'not_found'))
    .sort((a, b) => when(a) - when(b))
    .map((job) => ({ job, rejectedCode: payments.find((p) => p.requestId === job.id && p.side === side)?.code }));
}

/**
 * The 10-character M-Pesa code, in capitals, from what was typed or pasted: the code alone or the
 * whole message ("UA12BC34DE Confirmed. Ksh45.00 sent to…"). Null when there isn't one.
 */
export function findMpesaCode(typed: string): string | null {
  const text = typed.trim().toUpperCase();
  // Messages start with the code, sometimes with no space before "Confirmed". A code can be all letters.
  const start = text.match(/^([A-Z0-9]{10})(?=CONFIRMED|[^A-Z0-9]|$)/)?.[1];
  if (start && /[A-Z]/.test(start)) return start;
  // Something was copied before it, e.g. "MPESA: UA12BC34DE Confirmed": the first word that looks like a code.
  const inside = text.match(/\b(?=[A-Z]*\d)(?=\d*[A-Z])[A-Z0-9]{10}(?=CONFIRMED|\b)/)?.[0];
  if (inside) return inside;
  // The code alone, typed with spaces.
  const joined = text.replace(/\s+/g, '');
  return /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{10}$/.test(joined) ? joined : null;
}
