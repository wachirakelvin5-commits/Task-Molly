import { CLIENT_SERVICE_CHARGE_KES, RequestStatus, STATUS_LABELS, clientCost, toDate } from '../lib/serviceRequests';
import { STATUS_STYLES } from './RequestCard';

/** A slim card for a client's finished task: status ribbon, task name, what it cost and when it ended. */
export default function HistoryCard({ request }: { request: any; key?: string }) {
  const status = request.status as RequestStatus;
  const cost = clientCost(request);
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
      <div className="px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-rich-black leading-snug break-words">
            {request.serviceType || 'Service request'}
          </h3>
          <p className="text-[11px] text-rich-black/60">
            {STATUS_LABELS[status]} {ended ? ended.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-sm font-black text-rich-black">{cost === null ? 'Price not recorded' : `KES ${cost.toLocaleString()}`}</p>
          {!!cost && <p className="text-[10px] text-rich-black/50">incl. KES {CLIENT_SERVICE_CHARGE_KES} charge</p>}
        </div>
      </div>
    </div>
  );
}
