/**
 * When a provider never turns up: the client reports it and posts the job again, nobody is charged
 * for the missed visit, and an admin decides whether to suspend the provider (AdminComplaints.tsx).
 * No Firebase imports, so unit tests can use this. Keep in step with clientTransition in firestore.rules.
 */
import { jobStartsAt } from './jobStart';
import { toDate } from './requestModel';
import { PAY_TO_NUMBER, nairobiDay } from './serviceCharge';

export const NO_SHOW_REASON = 'Pro did not show';

/** How long after the start time the client can say the provider didn't turn up. */
export const NO_SHOW_WAIT_MS = 10 * 60 * 1000;

/**
 * From 10 minutes after the job starts, while it is in progress. Once the provider marks it complete,
 * the client reports a problem instead, unless the provider only did so after its day had passed.
 */
export function canReportNoShow(job: Record<string, any>, now = Date.now()): boolean {
  // The client brings the garments to the shop, or has said the tailor has them.
  if (job.handover === 'drop_off' || job.handoverConfirmedAt) return false;
  const start = jobStartsAt(job);
  if (start === null) return false;
  if (job.status === 'assigned' || job.status === 'in-progress') return now >= start + NO_SHOW_WAIT_MS;
  const started = toDate(job.startedAt);
  return job.status === 'awaiting-confirmation' && !!started && nairobiDay(started.getTime()) > job.scheduledDate;
}

/** The report an admin sees under New complaints, in the shape the rules for complaints ask for. */
export function noShowComplaint(job: Record<string, any>, clientId: string) {
  return {
    taskId: job.id as string,
    reporterId: clientId,
    reporterRole: 'client',
    targetId: job.providerId as string,
    reason: NO_SHOW_REASON,
    comment: `The client says the provider did not turn up for ${job.serviceType} (${job.scheduledTime || job.scheduledDate}). The provider had ${job.status === 'awaiting-confirmation' ? '' : 'not '}marked it complete. The job was cancelled without a charge and posted again for other providers.`,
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
