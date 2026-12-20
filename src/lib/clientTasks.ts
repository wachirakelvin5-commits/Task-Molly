// How a client's requests are grouped and ordered on the Home and Tasks pages.

import type { RequestStatus } from './requestModel';

export type TaskTab = 'new' | 'ongoing' | 'history';

export const TAB_STATUSES: Record<TaskTab, RequestStatus[]> = {
  new: ['pending', 'accepted'],
  ongoing: ['assigned', 'in-progress', 'awaiting-confirmation'],
  history: ['completed', 'cancelled'],
};

type RequestLike = { status?: string; issueReportedAt?: unknown };

/** The client has to do something: confirm the pro who offered, or sign off finished work. */
export function needsClientAction(request: RequestLike): boolean {
  return request.status === 'accepted' || (request.status === 'awaiting-confirmation' && !request.issueReportedAt);
}

export function tabForRequest(request: RequestLike): TaskTab {
  const tabs = Object.keys(TAB_STATUSES) as TaskTab[];
  return tabs.find((tab) => (TAB_STATUSES[tab] as string[]).includes(request.status || 'pending')) || 'new';
}

/**
 * The tasks worth showing on Home: anything waiting on the client first, then jobs under way,
 * then requests still looking for a pro. Finished and cancelled tasks stay in History.
 */
export function homeTasks<T extends RequestLike>(requests: T[], max = 3): T[] {
  const rank = (r: T) => (needsClientAction(r) ? 0 : tabForRequest(r) === 'ongoing' ? 1 : 2);
  return requests
    .filter((r) => tabForRequest(r) !== 'history')
    .map((request, index) => ({ request, index }))
    .sort((a, b) => rank(a.request) - rank(b.request) || a.index - b.index)
    .slice(0, max)
    .map(({ request }) => request);
}

export const TASK_STEPS = ['Requested', 'Confirmed', 'Done', 'Signed off'] as const;

/** How many of TASK_STEPS are complete for a request. */
export function stepsDone(status: string | undefined): number {
  switch (status) {
    case 'assigned':
    case 'in-progress':
      return 2;
    case 'awaiting-confirmation':
      return 3;
    case 'completed':
      return 4;
    default:
      return 1;
  }
}

/** First name for greetings, or null when the profile has no name. */
export function firstName(displayName?: string | null): string | null {
  return displayName?.trim().split(/\s+/)[0] || null;
}
