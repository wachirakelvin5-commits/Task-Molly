import { useState, useEffect } from 'react';
import { Plus, Download, Inbox } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import BackToHome from '../components/BackToHome';
import { useClientContext } from '../components/ClientLayout';
import ComplaintModal from '../components/ComplaintModal';
import CreateRequestModal from '../components/CreateRequestModal';
import RequestCard, { CardButton } from '../components/RequestCard';
import TaskSteps from '../components/TaskSteps';
import { toast } from 'sonner';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { TAB_STATUSES, TaskTab, needsClientAction } from '../lib/clientTasks';
import {
  REQUEST_EXPIRY_MS,
  cancelRequest,
  confirmCompletion,
  confirmHandover,
  confirmProvider,
  isRequestExpired,
  rejectProvider,
  repostRequest,
  reportIssue,
  toDate,
} from '../lib/serviceRequests';
import { HANDOVER_LABELS, formatDay, isHandover, isTailoring } from '../lib/tailoring';

const EMPTY_MESSAGES: Record<TaskTab, string> = {
  new: 'No new tasks. Requests you post appear here until a pro is confirmed.',
  ongoing: 'No ongoing tasks. Jobs move here once you confirm a pro.',
  history: 'No completed or cancelled tasks yet.',
};

function formatRemaining(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

export default function ClientTasks() {
  const { user, requests, loading } = useClientContext();
  // The open tab is in the address, so Home can link straight to the right one.
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const taskViewTab: TaskTab = tabParam === 'ongoing' || tabParam === 'history' ? tabParam : 'new';
  const setTaskViewTab = (tab: TaskTab) => setSearchParams({ tab }, { replace: true });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [complaintJob, setComplaintJob] = useState<any>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  // Re-evaluate expiry countdowns every minute.
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  const runAction = async (requestId: string, action: () => Promise<void>, successMessage: string) => {
    setBusyId(requestId);
    try {
      await action();
      toast.success(successMessage);
    } catch (err) {
      console.error('Request action failed:', err);
      toast.error('That action is no longer available. The task may have changed – please check its latest status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = (request: any) => {
    if (!window.confirm(`Cancel your ${request.serviceType} request?`)) return;
    runAction(request.id, () => cancelRequest(request.id), 'Request cancelled');
  };

  const tabRequests = (tab: TaskTab) => requests.filter(r => TAB_STATUSES[tab].includes(r.status));
  const visibleRequests = tabRequests(taskViewTab);
  const completedRequests = requests.filter(r => r.status === 'completed');

  const handleDownloadHistory = () => {
    const rows = tabRequests('history');
    if (rows.length === 0) {
      toast.info('No task history to download yet.');
      return;
    }
    try {
      const pdf = new jsPDF() as any;
      pdf.setFontSize(16);
      pdf.text('Task Molly – Task History', 14, 18);
      pdf.setFontSize(9);
      pdf.text(`${user.displayName || 'Client'} • Generated ${new Date().toLocaleString()}`, 14, 25);
      pdf.autoTable({
        startY: 32,
        head: [['Date', 'Service', 'Pro', 'Location', 'Amount (KES)', 'Status']],
        body: rows.map(r => [
          toDate(r.completedAt || r.cancelledAt || r.createdAt)?.toLocaleDateString() || '',
          r.serviceType,
          r.providerName || '—',
          r.location || '',
          Number(r.clientPrice ?? r.budget ?? 0).toLocaleString(),
          r.status === 'completed' ? 'Completed' : 'Cancelled',
        ]),
        headStyles: { fillColor: [26, 29, 32] },
        styles: { fontSize: 8 },
      });
      const total = completedRequests.reduce((sum, r) => sum + Number(r.clientPrice ?? r.budget ?? 0), 0);
      pdf.text(`Completed jobs total: KES ${total.toLocaleString()}`, 14, (pdf.lastAutoTable?.finalY || 40) + 10);
      pdf.save('Task-Molly_Task_History.pdf');
    } catch (err) {
      console.error('History PDF generation error:', err);
      toast.error('Failed to generate the PDF');
    }
  };

  const renderClientCard = (request: any) => {
    const busy = busyId === request.id;
    const pro = request.providerName || 'Your pro';

    switch (request.status) {
      case 'pending': {
        if (isRequestExpired(request, now)) {
          return (
            <RequestCard key={request.id} request={request} priceField="clientPrice" badge="Expired"
              note="No pro accepted this within 3 hours, so it's no longer shown to pros. Repost it to try again.">
              <CardButton variant="primary" disabled={busy} onClick={() => runAction(request.id, () => repostRequest(request.id), 'Reposted – pros can see it again')}>
                Repost
              </CardButton>
              <CardButton variant="danger" disabled={busy} onClick={() => handleCancel(request)}>Cancel</CardButton>
            </RequestCard>
          );
        }
        const posted = toDate(request.postedAt) || toDate(request.createdAt);
        const remaining = posted ? formatRemaining(posted.getTime() + REQUEST_EXPIRY_MS - now) : null;
        return (
          <RequestCard key={request.id} request={request} priceField="clientPrice"
            note={<>Shown to <b>{request.serviceCategory || 'matching'}</b> pros{remaining ? ` for another ${remaining}` : ''}. You'll confirm whoever accepts.</>}>
            <CardButton variant="danger" disabled={busy} onClick={() => handleCancel(request)}>Cancel request</CardButton>
          </RequestCard>
        );
      }
      case 'accepted':
        return (
          <RequestCard key={request.id} request={request} priceField="clientPrice"
            note={<><b>{pro}</b> offered to do this job{request.clientPrice ? <> for <b>KES {Number(request.clientPrice).toLocaleString()}</b></> : null}{isTailoring(request) && request.readyBy ? <>, with your garments ready by <b>{formatDay(request.readyBy)}</b></> : null}, paid to them directly. Task Molly's service charge is billed after the job. Confirm them to get started, or choose another pro.</>}>
            <CardButton variant="primary" disabled={busy} onClick={() => runAction(request.id, () => confirmProvider(request.id), `${pro} confirmed – moved to Ongoing`)}>
              Confirm {pro}
            </CardButton>
            <CardButton disabled={busy} onClick={() => runAction(request.id, () => rejectProvider(request.id, request.providerId), 'Request reopened for other pros')}>
              Choose another pro
            </CardButton>
          </RequestCard>
        );
      case 'assigned':
        return (
          <RequestCard key={request.id} request={request} priceField="clientPrice"
            note={isTailoring(request)
              ? <><TaskSteps status={request.status} /><b>{pro}</b> is confirmed. {isHandover(request.handover) ? HANDOVER_LABELS[request.handover] : 'Arrange the handover'} at the date and time on this request. They'll mark the garments received when they have them.</>
              : <><TaskSteps status={request.status} /><b>{pro}</b> is confirmed for this job and will mark it started when they begin.</>}>
            <CardButton variant="danger" disabled={busy} onClick={() => handleCancel(request)}>Cancel job</CardButton>
          </RequestCard>
        );
      case 'in-progress':
        if (isTailoring(request)) {
          return (
            <RequestCard key={request.id} request={request} priceField="clientPrice"
              note={request.handoverConfirmedAt
                ? <><TaskSteps status={request.status} /><b>{pro}</b> has your garments and is working on them. Any fitting appears above. You'll be asked to sign off once they're ready.</>
                : <><TaskSteps status={request.status} /><b>{pro}</b> says they've received your garments. Please confirm you handed them over, so there's a record of who has them.</>}>
              {!request.handoverConfirmedAt && (
                <CardButton variant="primary" disabled={busy} onClick={() => runAction(request.id, () => confirmHandover(request.id), 'Thanks – handover confirmed')}>
                  I handed them over
                </CardButton>
              )}
            </RequestCard>
          );
        }
        return (
          <RequestCard key={request.id} request={request} priceField="clientPrice"
            note={<><TaskSteps status={request.status} /><b>{pro}</b> is working on this. You'll be asked to sign off once they mark it done.</>} />
        );
      case 'awaiting-confirmation':
        return (
          <RequestCard key={request.id} request={request} priceField="clientPrice"
            note={request.issueReportedAt
              ? <><TaskSteps status={request.status} />You reported an issue and our team will follow up. Sign off once it's resolved.</>
              : isTailoring(request)
                ? <><TaskSteps status={request.status} /><b>{pro}</b> says your garments are ready. Sign off once you have them back and you're happy with the work, or report an issue.</>
                : <><TaskSteps status={request.status} /><b>{pro}</b> marked this job as done. Please confirm the work is complete, or report an issue.</>}>
            <CardButton variant="primary" disabled={busy} onClick={() => runAction(request.id, () => confirmCompletion(request.id), 'Job signed off – thank you!')}>
              {isTailoring(request) ? "I have them back – sign off" : 'Confirm completion'}
            </CardButton>
            {!request.issueReportedAt && (
              <CardButton variant="danger" disabled={busy} onClick={() => setComplaintJob(request)}>Report issue</CardButton>
            )}
          </RequestCard>
        );
      default:
        return (
          <RequestCard key={request.id} request={request} priceField="clientPrice"
            note={request.status === 'completed' && request.providerName ? <>Completed by <b>{request.providerName}</b>.</> : undefined} />
        );
    }
  };

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-accent-gold border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const tabs: { id: TaskTab; label: string }[] = [
    { id: 'new', label: 'New Tasks' },
    { id: 'ongoing', label: 'Ongoing' },
    { id: 'history', label: 'History' },
  ];

  const addButton = (className: string) => (
    <button
      onClick={() => setShowCreateModal(true)}
      className={`items-center justify-center gap-2.5 h-14 md:h-11 px-6 bg-rich-black hover:bg-black text-white text-base md:text-sm font-semibold rounded-full transition-colors cursor-pointer ${className}`}
    >
      <Plus size={18} /> Add New Service Request
    </button>
  );

  return (
    <div className="h-full max-w-5xl mx-auto px-5 pt-6 flex flex-col">
      <BackToHome />
      <div className="md:mt-3 flex items-center justify-between gap-4 shrink-0">
        <h1 className="text-[28px] font-medium tracking-tight leading-tight">Tasks & Requests</h1>
        {addButton('hidden md:flex')}
      </div>

      <div className="mt-4 shrink-0 grid grid-cols-3 md:w-[460px] p-1 rounded-full bg-[#f1ece3]">
        {tabs.map(({ id, label }) => {
          const items = tabRequests(id);
          const active = taskViewTab === id;
          return (
            <button
              key={id}
              onClick={() => setTaskViewTab(id)}
              aria-pressed={active}
              className={`relative h-11 rounded-full text-sm font-semibold whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${active ? 'bg-rich-black text-white' : 'text-rich-black/70 hover:text-rich-black'}`}
            >
              {label}
              {items.length > 0 && <span className="text-xs font-medium opacity-70">{items.length}</span>}
              {items.some(needsClientAction) && (
                <span className="absolute top-1 right-2 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-white" title="Needs your action" />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-4">
        {visibleRequests.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-6">
            <Inbox size={32} className="text-accent-gold" />
            <p className="text-sm text-rich-black/65 max-w-xs">{EMPTY_MESSAGES[taskViewTab]}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleRequests.map(renderClientCard)}
          </div>
        )}
        {taskViewTab === 'history' && visibleRequests.length > 0 && (
          <button
            onClick={handleDownloadHistory}
            className="mt-4 mx-auto flex items-center gap-2.5 px-5 h-11 bg-white border border-warm-gray hover:border-accent-gold rounded-full text-sm font-semibold transition-colors cursor-pointer"
          >
            <Download size={16} className="text-[#7d6744]" /> Download History
          </button>
        )}
      </div>

      <div className="md:hidden shrink-0 pb-4">{addButton('flex w-full')}</div>

      <ComplaintModal
        isOpen={!!complaintJob}
        onClose={() => setComplaintJob(null)}
        onSubmitted={() => {
          if (complaintJob) {
            reportIssue(complaintJob.id).catch(err => console.error('Could not flag issue on request:', err));
          }
        }}
        taskId={complaintJob?.id || ''}
        reporterId={user.uid}
        reporterRole="client"
        targetId={complaintJob?.providerId || ''}
      />

      <CreateRequestModal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setTaskViewTab('new');
        }}
        userId={user.uid}
        userName={user.displayName || 'Client'}
      />
    </div>
  );
}
