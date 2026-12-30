import { RequestStatus, STATUS_LABELS, chargeFor, toDate } from '../lib/serviceRequests';
import { taskRef } from '../lib/taskRef';
import { STATUS_STYLES } from './RequestCard';

/**
 * A slim card for a finished task: status ribbon, task name and number, then when it
 * ended and what Task Molly charged this side for it.
 */
export default function HistoryCard({ request, side }: { request: any; side: 'client' | 'provider'; key?: string }) {
  const status = request.status as RequestStatus;
  const charge = chargeFor(request, side);
  const ref = taskRef(request);
  const ended = toDate(status === 'completed' ? request.completedAt : request.cancelledAt) || toDate(request.updatedAt);

  return (
    <div
      data-testid="history-card"
      data-status={status}
      className="bg-white border border-warm-gray rounded-2xl shadow-sm overflow-hidden shrink-0"
    >
      <div
        data-testid="status-ribbon"
        className={`px-4 py-1 border-b text-[10px] font-black uppercase tracking-wider text-center ${STATUS_STYLES[status]}`}
      >
        {STATUS_LABELS[status]}
      </div>
      <div className="px-4 py-2.5 flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="min-w-0 text-sm font-bold text-rich-black leading-snug break-words">
            {request.serviceType || 'Service request'}
          </h3>
          {ref && <span data-testid="task-number" className="shrink-0 text-[11px] font-semibold text-rich-black/50">#{ref}</span>}
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[11px] text-rich-black/60">
            {STATUS_LABELS[status]} {ended ? ended.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
          </p>
          <p className="shrink-0 text-[11px] font-bold text-rich-black">{charge ? `${side === 'client' ? 'Service charge' : 'Platform fee'} KES ${charge}` : 'No charge'}</p>
        </div>
      </div>
    </div>
  );
}
