import { useState, useEffect } from 'react';
import { UserProfile } from '../types';
import { ArrowLeft, Plus, Download, Inbox, Activity, Receipt } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { useNavigate } from 'react-router-dom';
import ComplaintModal from '../components/ComplaintModal';
import CreateRequestModal from '../components/CreateRequestModal';
import TaskRequestModal from '../components/TaskRequestModal';
import { usePhoneOnJobs } from '../hooks/usePhoneOnJobs';
import { fetchOwnContact } from '../hooks/useRequestContact';
import type { RequestContact } from '../lib/requestContact';
import RequestCard, { CardButton } from '../components/RequestCard';
import HistoryCard from '../components/HistoryCard';
import SwipeDeck from '../components/SwipeDeck';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { toast } from 'sonner';
import { sendChargePrompts } from '../lib/payments';
import { HELD_MESSAGE, canCloseForProvider, isHeld, isOverdue } from '../lib/serviceCharge';
import { canReportNoShow } from '../lib/noShow';
import HeldNotice from '../components/HeldNotice';
import { buildHistoryPdf } from '../lib/historyPdf';
import { getPendingRequest, finalizePendingRequest as syncPendingRequestService } from '../lib/pendingRequestService';
import {
  cancelRequest,
  chargeFor,
  confirmCompletion,
  confirmHandover,
  confirmProvider,
  isRequestExpired,
  rejectProvider,
  reportIssue,
  repostRequest,
  toDate,
} from '../lib/serviceRequests';
import { isPastSchedule } from '../lib/clockTime';
import { isTailoring } from '../lib/tailoring';
import { useNow } from '../hooks/useNow';

type TaskTab = 'new' | 'ongoing' | 'history';

const TAB_STATUSES: Record<TaskTab, string[]> = {
  new: ['pending', 'accepted'],
  ongoing: ['assigned', 'in-progress', 'awaiting-confirmation'],
  history: ['completed', 'cancelled'],
};

const EMPTY_MESSAGES: Record<TaskTab, string> = {
  new: 'No new tasks. Requests you post appear here until a provider accepts.',
  ongoing: 'No ongoing tasks. Jobs move here as soon as a provider accepts.',
  history: 'No completed or cancelled tasks yet.',
};

interface ClientTasksProps {
  user: UserProfile;
}

export default function ClientTasks({ user }: ClientTasksProps) {
  const navigate = useNavigate();
  const [requests, setRequests] = useState<any[]>([]);
  usePhoneOnJobs(user, requests);
  const [loading, setLoading] = useState(true);
  const [taskViewTab, setTaskViewTab] = useState<TaskTab>('new');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [complaintJob, setComplaintJob] = useState<any>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [now] = useNow();
  // Jobs a provider has taken that the client has already seen in Ongoing; new ones show the red dot.
  const seenKey = `seen_accepted_${user.uid}`;
  const [seenAccepted, setSeenAccepted] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch { return []; }
  });
  const acceptKey = (r: any) => `${r.id}:${r.providerId}`;
  const [editing, setEditing] = useState<{ request: any; contact: RequestContact | null; noShow?: boolean } | null>(null);

  // A request filled in before login is posted once the user lands here signed in.
  useEffect(() => {
    if (!user.uid) return;

    const checkAndSync = async () => {
      if (!getPendingRequest() || isSyncing) return;
      setIsSyncing(true);
      try {
        await syncPendingRequestService(user);
      } finally {
        setIsSyncing(false);
      }
    };

    checkAndSync();
    const interval = setInterval(checkAndSync, 8000);
    return () => clearInterval(interval);
  }, [user.uid, isSyncing]);

  useEffect(() => {
    if (!user.uid) {
      setLoading(false);
      return;
    }

    if (!auth.currentUser) {
      const timeout = setTimeout(() => setLoading(false), 5000);
      return () => clearTimeout(timeout);
    }

    const q = query(collection(db, 'serviceRequests'), where('clientId', '==', user.uid));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a: any, b: any) => (toDate(b.createdAt)?.getTime() ?? Infinity) - (toDate(a.createdAt)?.getTime() ?? Infinity));
      setRequests(docs);
      setLoading(false);
    }, (err) => {
      handleFirestoreError(err, OperationType.LIST, 'serviceRequests');
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user.uid]);

  useEffect(() => {
    if (taskViewTab !== 'ongoing') return;
    const current = requests.filter((r) => r.status === 'assigned').map(acceptKey);
    if (current.every((key) => seenAccepted.includes(key))) return;
    setSeenAccepted(current);
    try { localStorage.setItem(seenKey, JSON.stringify(current)); } catch { /* private browsing: the dot just returns */ }
  }, [taskViewTab, requests]);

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

  // Signing off is what makes Task Molly's charges due, so the M-Pesa prompts follow it.
  const signOff = (requestId: string) => runAction(requestId, async () => {
    await confirmCompletion(requestId);
    void sendChargePrompts(requestId).then((message) => { if (message) toast.info(message, { duration: 10000 }); });
  }, 'Job signed off – thank you!');

  // Opens the request form filled in with this request. Saving also puts it back in front of pros.
  const handleEdit = async (request: any, noShow = false) => {
    setBusyId(request.id);
    try {
      setEditing({ request, contact: await fetchOwnContact(request), noShow });
    } catch (err) {
      console.error('Could not load the request to edit:', err);
      toast.error('Could not open this request. Please check your connection and try again.');
    } finally {
      setBusyId(null);
    }
  };

  // One tap puts the request back in front of pros, unless its time has passed: then they pick a new one.
  const handleRepost = (request: any) => {
    if (isPastSchedule(request)) {
      toast.info('The time on this request has passed. Choose a new date and time, then save.');
      return handleEdit(request);
    }
    return runAction(request.id, () => repostRequest(request.id), 'Reposted – pros can see it again');
  };

  // The provider never came: pick a new date and time, and it goes to other pros. Nothing is saved until they post it.
  const handleNoShow = (request: any) => {
    if (!window.confirm(`${request.providerName || 'Your provider'} didn't turn up? Choose a new date and time, and we'll offer your request to other providers. You won't be charged for the missed visit, and we'll look into it.`)) return;
    handleEdit(request, true);
  };

  const handleCancel = (request: any) => {
    if (!window.confirm(`Cancel your ${request.serviceType} request?`)) return;
    runAction(request.id, () => cancelRequest(request.id), 'Request cancelled');
  };

  // A job marked complete holds the client on Ongoing until they confirm it (ChargeGate does the other screens).
  const held = requests.some(r => isHeld(r, 'client', now));
  useEffect(() => { if (held) setTaskViewTab('ongoing'); }, [held]);
  const stopIfHeld = () => {
    if (held) toast.error(HELD_MESSAGE.client, { id: 'held' });
    return held;
  };

  const tabRequests = (tab: TaskTab) => {
    const list = requests.filter(r => TAB_STATUSES[tab].includes(r.status));
    return held ? [...list.filter(r => isHeld(r, 'client', now)), ...list.filter(r => !isHeld(r, 'client', now))] : list;
  };
  const visibleRequests = tabRequests(taskViewTab);
  const completedRequests = requests.filter(r => r.status === 'completed');

  const handleDownloadHistory = () => {
    const rows = tabRequests('history');
    if (rows.length === 0) {
      toast.info('No task history to download yet.');
      return;
    }
    try {
      const total = completedRequests.reduce((sum, r) => sum + chargeFor(r, 'client'), 0);
      const pdf = buildHistoryPdf({
        title: 'Task Molly – Task History',
        name: user.displayName || 'Client',
        columns: ['Date', 'Service', 'Pro', 'Location', 'Service charge (KES)', 'Status'],
        rows: rows.map(r => [
          toDate(r.completedAt || r.cancelledAt || r.createdAt)?.toLocaleDateString() || '',
          r.serviceType,
          r.providerName || '—',
          r.location || '',
          r.status === 'completed' ? String(chargeFor(r, 'client')) : '—',
          r.status === 'completed' ? 'Completed' : 'Cancelled',
        ]),
        total: `Task Molly service charges: KES ${total.toLocaleString()}`,
      });
      pdf.save('Task-Molly_Task_History.pdf');
    } catch (err) {
      console.error('History PDF generation error:', err);
      toast.error('Failed to generate the PDF');
    }
  };

  // Back: History → Ongoing; from Ongoing or New Tasks, the client's dashboard.
  const handleBack = () => {
    if (stopIfHeld()) return;
    if (taskViewTab === 'history') setTaskViewTab('ongoing');
    else navigate('/dashboard');
  };

  const renderClientCard = (request: any) => {
    const busy = busyId === request.id;
    const pro = request.providerName || 'Your pro';
    // Its day has passed and the provider hasn't marked it complete: the client can close it instead.
    const jobIsDone = canCloseForProvider(request, now) && (
      <CardButton
        variant="primary"
        disabled={busy}
        onClick={() => window.confirm('Is this job done? It moves to History and your service charge is due.') && signOff(request.id)}
      >
        The job is done
      </CardButton>
    );

    const noShow = canReportNoShow(request, now) && (
      <CardButton variant="danger" disabled={busy} onClick={() => handleNoShow(request)}>Provider didn’t turn up</CardButton>
    );

    switch (request.status) {
      case 'pending': {
        // Pros stop seeing a request after 3 hours (REQUEST_EXPIRY_MS).
        const notFound = isRequestExpired(request, now);
        return (
          <RequestCard fill layout="new" key={request.id} request={request} side="client" badge={notFound ? 'Provider not found' : undefined}>
            {notFound
              ? <CardButton variant="primary" disabled={busy} onClick={() => handleRepost(request)}>Repost</CardButton>
              : <CardButton variant="primary" disabled={busy} onClick={() => handleEdit(request)}>Re-edit</CardButton>}
            <CardButton variant="danger" disabled={busy} onClick={() => handleCancel(request)}>Cancel request</CardButton>
          </RequestCard>
        );
      }
      // Accepted in an older version of the app, before jobs went straight to Ongoing.
      case 'accepted':
        return (
          <RequestCard fill layout="new" key={request.id} request={request} side="client">
            <CardButton variant="primary" disabled={busy} onClick={() => runAction(request.id, () => confirmProvider(request.id), `${pro} confirmed – moved to Ongoing`)}>
              Confirm {pro}
            </CardButton>
            <CardButton disabled={busy} onClick={() => runAction(request.id, () => rejectProvider(request.id, request.providerId), 'Request reopened for other pros')}>
              Choose another pro
            </CardButton>
          </RequestCard>
        );
      // Ongoing: the same card as New tasks, with each button on its own row above "Message provider".
      case 'assigned':
        // Once its day has passed it can only be finished, not cancelled or passed on.
        if (isOverdue(request, now)) return <RequestCard fill layout="new" key={request.id} request={request} side="client">{jobIsDone}{noShow}</RequestCard>;
        return (
          <RequestCard fill layout="new" key={request.id} request={request} side="client">
            {/* Side by side, so everything fits on a small phone */}
            <div className="grid grid-cols-2 gap-2">
              <CardButton
                disabled={busy}
                onClick={() => window.confirm(`Find another pro? ${pro} loses this job and it's offered to other providers.`) &&
                  runAction(request.id, () => rejectProvider(request.id, request.providerId), 'Offered to other pros – see New Tasks')}
              >
                Find another pro
              </CardButton>
              <CardButton variant="danger" disabled={busy} onClick={() => handleCancel(request)}>Cancel request</CardButton>
            </div>
            {noShow}
          </RequestCard>
        );
      case 'in-progress':
        return (
          <RequestCard fill layout="new" key={request.id} request={request} side="client">
            {isTailoring(request) && !request.handoverConfirmedAt && (
              <CardButton variant="primary" disabled={busy} onClick={() => runAction(request.id, () => confirmHandover(request.id), 'Thanks – handover confirmed')}>
                I handed the garments over
              </CardButton>
            )}
            {jobIsDone}
            {noShow}
          </RequestCard>
        );
      case 'awaiting-confirmation':
        return (
          <RequestCard fill layout="new" key={request.id} request={request} side="client"
            badge={request.issueReportedAt ? 'Issue reported' : undefined}>
            <CardButton variant="primary" disabled={busy} onClick={() => signOff(request.id)}>
              {isTailoring(request) ? "I have them back – sign off" : 'Confirm completion'}
            </CardButton>
            {!request.issueReportedAt && (
              <CardButton variant="danger" disabled={busy} onClick={() => setComplaintJob(request)}>Report issue</CardButton>
            )}
            {noShow}
          </RequestCard>
        );
      default:
        return <HistoryCard key={request.id} request={request} side="client" />;
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-primary-bg flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-accent-gold border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const tabs: { id: TaskTab; label: string; icon: typeof Inbox }[] = [
    { id: 'new', label: 'New Tasks', icon: Inbox },
    { id: 'ongoing', label: 'Ongoing', icon: Activity },
    { id: 'history', label: 'History', icon: Receipt },
  ];
  const needsAction = (r: any) => r.status === 'accepted' || (r.status === 'assigned' && !seenAccepted.includes(acceptKey(r))) || (r.status === 'awaiting-confirmation' && !r.issueReportedAt);

  return (
    <div className="h-[100dvh] max-h-[100dvh] bg-primary-bg p-3 sm:p-6 overflow-hidden flex items-stretch justify-center">
      {/* Same frame as the "add a request" pop-up */}
      <div className="bg-primary-bg border border-warm-gray rounded-3xl sm:rounded-[2rem] shadow-2xl w-full max-w-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 bg-white border-b border-warm-gray/60 shrink-0">
          <span className="w-[60px] shrink-0" aria-hidden="true" />
          <h1 className="text-sm sm:text-base font-black text-rich-black tracking-tight text-center truncate">
            Tasks & <span className="text-accent-gold">Requests</span>
          </h1>
          <button
            onClick={() => { if (!stopIfHeld()) setShowCreateModal(true); }}
            className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-extrabold px-2.5 py-1.5 rounded-full bg-accent-gold/15 text-accent-gold border border-accent-gold/30 hover:bg-accent-gold/25 cursor-pointer shrink-0"
          >
            <Plus size={12} />
            <span>New</span>
          </button>
        </div>

        {held && <HeldNotice side="client" />}
        <div className="flex-1 min-h-0 px-3 sm:px-4 pt-3 pb-2">
          {visibleRequests.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-6">
              <Inbox size={32} className="text-accent-gold/60" />
              <p className="text-sm text-rich-black/60 max-w-xs">{EMPTY_MESSAGES[taskViewTab]}</p>
            </div>
          ) : taskViewTab === 'history' ? (
            <div data-testid="history-list" className="h-full overflow-y-auto overscroll-contain flex flex-col gap-2.5 pb-1">
              {visibleRequests.map(renderClientCard)}
            </div>
          ) : (
            <SwipeDeck alwaysShowPosition={!held} resetKey={`${taskViewTab}${held}`} items={visibleRequests.map(renderClientCard)} />
          )}
        </div>

        <div className="flex items-center justify-center px-3 pt-2 pb-2 shrink-0 w-full border-t border-warm-gray/60">
          <div className="flex items-center gap-1.5 bg-neutral-100/70 p-1 rounded-2xl border border-warm-gray/50">
            {tabs.map(({ id, label, icon: Icon }) => {
              const items = tabRequests(id);
              const active = taskViewTab === id;
              return (
                <button
                  key={id}
                  onClick={() => { if (!stopIfHeld()) setTaskViewTab(id); }}
                  className={`relative px-2 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1 sm:gap-1.5 cursor-pointer ${
                    active ? 'bg-rich-black text-white shadow-sm' : 'bg-white text-rich-black/60 border border-warm-gray/60 hover:border-accent-gold'
                  }`}
                >
                  <Icon size={13} className="text-accent-gold" />
                  <span>{label}</span>
                  <span className={`px-1.5 rounded-full text-[10px] font-bold ${active ? 'bg-accent-gold text-white' : 'bg-warm-gray text-rich-black/60'}`}>
                    {items.length}
                  </span>
                  {items.some(needsAction) && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-white" title="Needs your action" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer: Back bottom left (download History on the History tab) */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 bg-white border-t border-warm-gray/60 shrink-0">
          <button
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-rich-black/70 hover:text-accent-gold transition-colors py-1.5 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 cursor-pointer shrink-0"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
          {taskViewTab === 'history' && visibleRequests.length > 0 && (
            <button
              onClick={handleDownloadHistory}
              aria-label="Download history"
              title="Download history"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rich-black hover:bg-black text-white hover:text-accent-gold rounded-full text-[10px] font-bold uppercase tracking-wider shadow-md transition-all active:scale-95 cursor-pointer shrink-0"
            >
              <Download size={13} className="text-accent-gold" />
              <span>History</span>
            </button>
          )}
        </div>
      </div>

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

      {editing && <TaskRequestModal editing={editing} onClose={() => setEditing(null)} />}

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
