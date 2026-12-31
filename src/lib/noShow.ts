/**
 * When a provider never turns up: the client reports it and posts the job again, nobody is charged
 * for the missed visit, and an admin decides whether to suspend the provider (AdminComplaints.tsx).
 * No Firebase imports, so unit tests can use this. Keep in step with clientTransition in firestore.rules.
 */
import { toDate } from './requestModel';
import { PAY_TO_NUMBER, nairobiDay } from './serviceCharge';

export const NO_SHOW_REASON = 'Provider didn’t turn up';

const dayOf = (value: unknown) => {
  const date = toDate(value);
  return date ? nairobiDay(date.getTime()) : null;
};

/**
 * The job's day has passed and the provider never tapped Start job on it. Tapping it later doesn't
 * hide a missed visit: the app makes an overdue provider do that before they can carry on.
 */
export function canReportNoShow(job: Record<string, any>, now = Date.now()): boolean {
  // The client brings the garments to the shop, so nobody was due to turn up.
  if (job.handover === 'drop_off') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(job.scheduledDate ?? '')) return false;
  // Taken after its own date (e.g. just past midnight): the day it was taken counts.
  const accepted = dayOf(job.acceptedAt);
  const day = accepted && accepted > job.scheduledDate ? accepted : job.scheduledDate;
  if (job.status === 'assigned') return nairobiDay(now) > day;
  if (job.status !== 'in-progress' && job.status !== 'awaiting-confirmation') return false;
  const started = dayOf(job.startedAt);
  return !!started && started > day;
}

/** The report an admin sees under New complaints, in the shape the rules for complaints ask for. */
export function noShowComplaint(job: Record<string, any>, clientId: string) {
  return {
    taskId: job.id as string,
    reporterId: clientId,
    reporterRole: 'client',
    targetId: job.providerId as string,
    reason: NO_SHOW_REASON,
    comment: `The client says the provider did not turn up for ${job.serviceType} (${job.scheduledTime || job.scheduledDate}). The job was cancelled without a charge and posted again for other providers.`,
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
