/**
 * When a provider never turns up: the client reports it and posts the job again, nobody is charged
 * for the missed visit, and an admin decides whether to suspend the provider (AdminComplaints.tsx).
 * No Firebase imports, so unit tests can use this. Keep in step with clientTransition in firestore.rules.
 */
import { toDate } from './requestModel';
import { PAY_TO_NUMBER, nairobiDay } from './serviceCharge';

export const NO_SHOW_REASON = 'Provider didn’t turn up';

/** How long after the start time the client can say the provider didn't turn up. */
export const NO_SHOW_WAIT_MS = 10 * 60 * 1000;

/** The job's start in Nairobi time. A request without a clear time counts from the end of its day. */
function startOf(job: Record<string, any>): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(job.scheduledDate ?? '')) return null;
  const clock = String(job.scheduledTimeSlot ?? '').match(/^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/);
  const hour = clock ? (Number(clock[1]) % 12) + (clock[3] === 'PM' ? 12 : 0) : 23;
  return Date.parse(`${job.scheduledDate}T${String(hour).padStart(2, '0')}:${clock ? clock[2] : '59'}:00+03:00`);
}

/**
 * From 10 minutes after the start time, and still once the provider taps Start job, because they can
 * tap it without being there. Once they mark the job complete, the client reports a problem instead,
 * unless the provider only started it after its day had passed (the app makes an overdue provider do
 * that before they can carry on).
 */
export function canReportNoShow(job: Record<string, any>, now = Date.now()): boolean {
  // The client brings the garments to the shop, or has said the tailor has them.
  if (job.handover === 'drop_off' || job.handoverConfirmedAt) return false;
  const start = startOf(job);
  if (start === null) return false;
  if (job.status === 'assigned' || job.status === 'in-progress') {
    // Taken after its start time: the provider gets 10 minutes from when they took it.
    return now >= Math.max(start, toDate(job.acceptedAt)?.getTime() ?? 0) + NO_SHOW_WAIT_MS;
  }
  const started = toDate(job.startedAt);
  return job.status === 'awaiting-confirmation' && !!started && nairobiDay(started.getTime()) > job.scheduledDate;
}

/** Helps the admin judge the report: did the provider say they had started? */
function tappedStart(job: Record<string, any>): string {
  const started = toDate(job.startedAt);
  if (!started) return 'The provider had not tapped Start job.';
  return `The provider tapped Start job on ${started.toLocaleString('en-GB', { timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}.`;
}

/** The report an admin sees under New complaints, in the shape the rules for complaints ask for. */
export function noShowComplaint(job: Record<string, any>, clientId: string) {
  return {
    taskId: job.id as string,
    reporterId: clientId,
    reporterRole: 'client',
    targetId: job.providerId as string,
    reason: NO_SHOW_REASON,
    comment: `The client says the provider did not turn up for ${job.serviceType} (${job.scheduledTime || job.scheduledDate}). ${tappedStart(job)} The job was cancelled without a charge and posted again for other providers.`,
    status: 'new',
  };
}

/** Opens the admin's own email app with the apology written, ready to check and send. */
export function apologyMailto(email: string, clientName: string, serviceType: string): string {
  const body = [
    `Hello ${clientName || 'there'},`,
    `We are sorry that your provider did not turn up${serviceType ? ` for ${serviceType}` : ''}. That is not the service we want you to have.`,
    'You will not be charged for the missed visit, and your request has been offered to other providers. We are looking into what happened.',
    `If you need any help, WhatsApp us on ${PAY_TO_NUMBER}.`,
    'Task Molly',
  ].join('\r\n\r\n');
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent('Sorry your provider did not turn up')}&body=${encodeURIComponent(body)}`;
}
