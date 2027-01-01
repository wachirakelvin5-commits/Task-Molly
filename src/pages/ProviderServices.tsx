import { hasStartTime, liveStatus } from '../lib/jobStart';
import { useState, useEffect } from 'react';
import { UserProfile } from '../types';
import { ArrowLeft, Download, Inbox, Sparkles } from 'lucide-react';
import { db } from '../firebase';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { collection, query, where, onSnapshot, doc } from 'firebase/firestore';
import { usePhoneOnJobs } from '../hooks/usePhoneOnJobs';
import { buildHistoryPdf } from '../lib/historyPdf';
import RequestCard, { CardButton } from '../components/RequestCard';
import { useNow } from '../hooks/useNow';
import HistoryCard from '../components/HistoryCard';
import SwipeDeck from '../components/SwipeDeck';
import {
  SERVICE_CATEGORIES,
  acceptRequest,
  isRequestExpired,
  bookFitting,
  chargeFor,
  finishJob,
  markJobComplete,
  startJob,
  toDate,
  whyNotOffered,
  withdrawAcceptance,
} from '../lib/serviceRequests';
import { isForServices } from '../lib/serviceMatch';
import { saveActiveServices } from '../lib/verificationService';
import { findService } from '../data/serviceCatalog';
import { HELD_MESSAGE, PROVIDER_JOB_STATUSES, isHeld } from '../lib/serviceCharge';
import HeldNotice from '../components/HeldNotice';
import { localIsoDate } from '../lib/requestForm';
import { formatFitting, isTailoring, isValidFittingAt, isValidReadyBy } from '../lib/tailoring';

const ACTIVE_STATUSES = ['accepted', 'assigned', 'in-progress', 'awaiting-confirmation'];
const HISTORY_STATUSES = ['completed', 'cancelled'];

type ProviderTab = 'available' | 'active' | 'history';

const byNewest = (a: any, b: any) =>
  (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0);

interface ProviderServicesProps {
  user: UserProfile;
}

export default function ProviderServices({ user }: ProviderServicesProps) {
  const navigate = useNavigate();
  const [savedServices, setSavedServices] = useState<string[]>(() => user.services || []);
  // The services an admin approved. null = not known yet.
  const [activeServices, setActiveServices] = useState<string[] | null>(() => user.activeServices ?? null);
  const [activeTab, setActiveTab] = useState<ProviderTab>('available');
  const [openRequests, setOpenRequests] = useState<any[]>([]);
  const [myJobs, setMyJobs] = useState<any[]>([]);
  usePhoneOnJobs(user, myJobs);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, refreshNow] = useNow();
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`ignored_tasks_${user.uid}`) || '[]');
    } catch {
      return [];
    }
  });

  // Follow the saved profile (the user prop can be stale after edits, or after an admin
  // approves a verification). Categories are granted by an admin, so only read them here.
  useEffect(() => {
    if (!user.uid) return;
    return onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      const services: string[] = snapshot.data()?.services || [];
      setSavedServices(services);
      const active = snapshot.data()?.activeServices;
      setActiveServices(Array.isArray(active) ? active : null);
    }, (err) => console.warn('Could not load provider profile:', err));
  }, [user.uid]);

  // Open requests in this provider's categories. The rules only show a provider requests in a
  // category saved on their record exactly as an admin granted it (an old service name doesn't
  // count), and refuse the whole query if it asks for any other.
  const openRequestCategories = SERVICE_CATEGORIES.filter(c => savedServices.includes(c));
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Approved before the list of services was kept on their record: work it out once and save it.
  const needsActiveServices = activeServices === null && openRequestCategories.length > 0;
  useEffect(() => {
    if (!user.uid || !needsActiveServices) return;
    saveActiveServices(user.uid, savedServices).catch((err) => {
      console.warn('Could not work out active services:', err);
      setLoadFailed(true);
    });
  }, [user.uid, needsActiveServices, attempt]);
  const noneActive = openRequestCategories.length === 0 || activeServices?.length === 0;

  useEffect(() => {
    if (!user.uid || openRequestCategories.length === 0) {
      setOpenRequests([]);
      setLoadFailed(false);
      return;
    }
    const q = query(
      collection(db, 'serviceRequests'),
      where('status', '==', 'pending'),
      where('serviceCategory', 'in', openRequestCategories)
    );
    return onSnapshot(q, (snapshot) => {
      setLoadFailed(false);
      setOpenRequests(snapshot.docs.map(d => ({ id: d.id, ...d.data() })).sort(byNewest));
    }, (err) => {
      console.warn('Could not list open requests:', err);
      setLoadFailed(true);
    });
  }, [user.uid, openRequestCategories.join('|'), attempt]);

  // Everything this provider has accepted, is working on, or has finished.
  useEffect(() => {
    if (!user.uid) return;
    const q = query(
      collection(db, 'serviceRequests'),
      where('providerId', '==', user.uid),
      where('status', 'in', PROVIDER_JOB_STATUSES)
    );
    return onSnapshot(q, (snapshot) => {
      setMyJobs(snapshot.docs.map(d => ({ id: d.id, ...d.data() })).sort(byNewest));
    }, (err) => {
      console.warn('Could not list your jobs:', err);
    });
  }, [user.uid]);

  const availableTasks = openRequests.filter(r =>
    isForServices(r, activeServices || []) && !hiddenIds.includes(r.id) && !whyNotOffered(r, user.uid, now)
  );
  const unsortedJobs = myJobs.filter(j => ACTIVE_STATUSES.includes(j.status));
  // A job whose day has passed holds the provider on My Jobs until it's marked complete, and comes
  // first there (ChargeGate does the other screens).
  const isHeldJob = (j: any) => isHeld(j, 'provider', now);
  const held = unsortedJobs.some(isHeldJob);
  const activeJobs = held ? [...unsortedJobs.filter(isHeldJob), ...unsortedJobs.filter(j => !isHeldJob(j))] : unsortedJobs;
  useEffect(() => { if (held) setActiveTab('active'); }, [held]);
  const stopIfHeld = () => {
    if (held) toast.error(HELD_MESSAGE.provider, { id: 'held' });
    return held;
  };
  const historyJobs = myJobs.filter(j => HISTORY_STATUSES.includes(j.status));
  const completedJobs = historyJobs.filter(j => j.status === 'completed');
  const totalFees = completedJobs.reduce((sum, j) => sum + chargeFor(j, 'provider'), 0);

  const runAction = async (requestId: string, action: () => Promise<void>, successMessage: string, nextTab?: ProviderTab) => {
    setBusyId(requestId);
    try {
      await action();
      toast.success(successMessage);
      if (nextTab) setActiveTab(nextTab);
    } catch (err) {
      console.error('Job action failed:', err);
      toast.error('That action is no longer available – the request may have been taken, cancelled or expired.');
    } finally {
      setBusyId(null);
    }
  };

  const acceptTask = (task: any, readyBy?: string) => {
    // Its 3 hours may have run out since the list was last checked: take it off the list and say so.
    if (isRequestExpired(task)) {
      refreshNow();
      toast.info('This request has expired. The client can post it again.');
      return;
    }
    const phoneNote = user.phone
      ? 'The client will see your phone number.'
      : 'You have no phone number on your profile, so the client can only message you. You can add one under Edit profile.';
    if (!window.confirm(`Accept this job? Once you accept, it's yours and you can't withdraw. ${phoneNote}`)) return;
    runAction(task.id, () => acceptRequest(task.id, { uid: user.uid, displayName: user.displayName }, readyBy), 'Accepted – the job is yours. Message the client to agree the details.', 'active');
  };

  const hideRequest = (requestId: string) => {
    const updated = [...hiddenIds, requestId];
    setHiddenIds(updated);
    localStorage.setItem(`ignored_tasks_${user.uid}`, JSON.stringify(updated));
  };

  const handleDownloadHistory = () => {
    if (historyJobs.length === 0) {
      toast.info('No task history to download yet.');
      return;
    }
    try {
      const pdf = buildHistoryPdf({
        title: 'Task Molly – Provider Task History',
        name: user.displayName || 'Service Provider',
        columns: ['Date', 'Service', 'Client', 'Location', 'Platform fee (KES)', 'Status'],
        rows: historyJobs.map(j => [
          toDate(j.completedAt || j.cancelledAt || j.createdAt)?.toLocaleDateString() || '',
          j.serviceType,
          j.clientName || 'Client',
          j.location || '',
          j.status === 'completed' ? String(chargeFor(j, 'provider')) : '—',
          j.status === 'completed' ? 'Completed' : 'Cancelled',
        ]),
        total: `Task Molly platform fees: KES ${totalFees.toLocaleString()}`,
      });
      pdf.save('Task-Molly_Provider_History.pdf');
    } catch (err) {
      console.error('Statement PDF error:', err);
      toast.error('Could not download history PDF');
    }
  };

  const renderJobCard = (job: any) => {
    const busy = busyId === job.id;

    switch (job.status) {
      // Accepted in an older version of the app: still waiting for the client, so not locked in yet.
      case 'accepted':
        return (
          <RequestCard fill layout="new" key={job.id} request={job} side="provider">
            <CardButton disabled={busy} onClick={() => runAction(job.id, () => withdrawAcceptance(job.id), 'You withdrew from this request')}>
              Withdraw
            </CardButton>
          </RequestCard>
        );
      case 'assigned': {
        // In progress from its start time, without the provider tapping anything.
        const status = liveStatus(job, now);
        const live = { ...job, status };
        if (isHeldJob(job) || (status === 'in-progress' && !isTailoring(job))) {
          return (
            <RequestCard fill layout="new" key={job.id} request={live} side="provider">
              <CardButton variant="primary" disabled={busy} onClick={() => runAction(job.id, () => finishJob(job.id, job.status), 'Marked as done – waiting for client sign-off')}>
                Mark job complete
              </CardButton>
            </RequestCard>
          );
        }
        if (isTailoring(job)) {
          return (
            <RequestCard fill layout="new" key={job.id} request={live} side="provider">
              <CardButton variant="primary" disabled={busy} onClick={() => runAction(job.id, () => startJob(job.id), 'Garments received – the client will confirm the handover')}>
                Garments received
              </CardButton>
            </RequestCard>
          );
        }
        return (
          <RequestCard fill layout="new" key={job.id} request={live} side="provider">
            {!hasStartTime(job) && (
              <CardButton variant="primary" disabled={busy} onClick={() => runAction(job.id, () => startJob(job.id), 'Job started')}>
                Start job
              </CardButton>
            )}
          </RequestCard>
        );
      }
      case 'in-progress':
        if (isTailoring(job)) {
          return (
            <RequestCard fill layout="new" key={job.id} request={job} side="provider">
              <FittingBooker
                current={typeof job.fittingAt === 'string' ? job.fittingAt : undefined}
                busy={busy}
                onBook={(when) => runAction(job.id, () => bookFitting(job.id, when), `Fitting booked for ${formatFitting(when)}`)}
              />
              <CardButton variant="primary" disabled={busy} onClick={() => runAction(job.id, () => markJobComplete(job.id), 'Marked as ready – waiting for the client to sign off')}>
                Garments ready
              </CardButton>
            </RequestCard>
          );
        }
        return (
          <RequestCard fill layout="new" key={job.id} request={job} side="provider">
            <CardButton variant="primary" disabled={busy} onClick={() => runAction(job.id, () => markJobComplete(job.id), 'Marked as done – waiting for client sign-off')}>
              Mark job complete
            </CardButton>
          </RequestCard>
        );
      case 'awaiting-confirmation':
        return (
          <RequestCard fill layout="new" key={job.id} request={job} side="provider"
            badge={job.issueReportedAt ? 'Issue reported' : undefined} />
        );
      default:
        return <HistoryCard key={job.id} request={job} side="provider" />;
    }
  };

  // Back steps through the tabs: Task History → My Jobs → Available Tasks → the pro's profile page.
  const handleBack = () => {
    if (stopIfHeld()) return;
    if (activeTab === 'history') setActiveTab('active');
    else if (activeTab === 'active') setActiveTab('available');
    else navigate('/provider-dashboard');
  };

  const tabs: { id: ProviderTab; label: string; count: number }[] = [
    { id: 'available', label: 'Available Tasks', count: availableTasks.length },
    { id: 'active', label: 'My Jobs', count: activeJobs.length },
    { id: 'history', label: 'Task History', count: historyJobs.length },
  ];

  const emptyState = (message: string) => (
    <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-6">
      <Inbox size={32} className="text-accent-gold/60" />
      <p className="text-sm text-rich-black/60 max-w-xs">{message}</p>
    </div>
  );

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden bg-primary-bg p-3 sm:p-6 flex items-stretch justify-center">
      {/* Same frame as the "add a request" pop-up */}
      <div className="bg-primary-bg border border-warm-gray rounded-3xl sm:rounded-[2rem] shadow-2xl w-full max-w-xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-center px-4 sm:px-5 py-3.5 bg-white border-b border-warm-gray/60 shrink-0">
          <h1 className="text-sm sm:text-base font-black text-rich-black tracking-tight text-center truncate">
            Tasks & <span className="text-accent-gold">Requests</span>
          </h1>
        </div>

        {held && <HeldNotice side="provider" />}
        <div className="flex-1 min-h-0 px-3 sm:px-4 py-3 flex flex-col">
          {activeTab === 'available' && (
            noneActive
              ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-6 py-6">
                  <div className="w-14 h-14 rounded-full bg-accent-gold/10 border border-accent-gold/20 flex items-center justify-center text-accent-gold">
                    <Sparkles size={24} />
                  </div>
                  <h3 className="text-sm font-bold text-rich-black">No Approved Categories Yet</h3>
                  <p className="text-xs text-rich-black/60 max-w-xs">
                    Send your documents for each service you offer under My Services. Client requests show up here once Task Molly approves them.
                  </p>
                  <button
                    onClick={() => navigate('/provider-my-services')}
                    className="mt-1 px-4 py-2 bg-rich-black hover:bg-black text-white hover:text-accent-gold rounded-full text-xs font-bold uppercase tracking-wider shadow-sm transition-all active:scale-95 cursor-pointer"
                  >
                    Go to My Services
                  </button>
                </div>
              )
              : loadFailed
                ? (
                  <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-6">
                    <p className="text-sm text-rich-black/60 max-w-xs">We couldn't load the available tasks. Check your connection and try again.</p>
                    <CardButton onClick={() => setAttempt(a => a + 1)}>Try again</CardButton>
                  </div>
                )
              : !activeServices
                ? emptyState('Loading your tasks…')
              : availableTasks.length === 0
                ? emptyState(`No open requests for ${activeServices.map((id) => findService(id)?.name || id).join(', ')} right now. New ones appear here automatically.`)
                : (
                  <SwipeDeck alwaysShowPosition resetKey="available" items={availableTasks.map(task => (
                      <RequestCard fill layout="new" key={task.id} request={task} side="provider" badge="Open request">
                        <AcceptTask
                          needsReadyBy={isTailoring(task)}
                          busy={busyId === task.id}
                          onAccept={(readyBy) => acceptTask(task, readyBy)}
                          onSkip={() => hideRequest(task.id)}
                        />
                      </RequestCard>
                    ))} />
                )
          )}

          {activeTab === 'active' && (
            activeJobs.length === 0
              ? emptyState('No jobs yet. Requests you accept show up here.')
              : <SwipeDeck alwaysShowPosition={!held} resetKey={`active${held}`} items={activeJobs.map(renderJobCard)} />
          )}

          {activeTab === 'history' && (
            historyJobs.length === 0
              ? emptyState('Completed and cancelled jobs will appear here.')
              : (
                <div data-testid="history-list" className="h-full overflow-y-auto overscroll-contain flex flex-col gap-2.5 pb-1">
                  {historyJobs.map(renderJobCard)}
                </div>
              )
          )}
        </div>

        {/* Tabs, within thumb's reach just above the footer */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0 px-3 py-2 bg-white border-t border-warm-gray/60">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => { if (!stopIfHeld()) setActiveTab(tab.id); }}
              className={`relative flex-auto justify-center px-2 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1 shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-rich-black text-white shadow-md'
                  : 'bg-white text-rich-black/60 border border-warm-gray hover:border-accent-gold'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 rounded-full text-[10px] ${activeTab === tab.id ? 'bg-accent-gold text-white font-bold' : 'bg-warm-gray text-rich-black/60'}`}>
                {tab.count}
              </span>
              {/* A job is waiting for the pro to start it */}
              {tab.id === 'active' && activeJobs.some(j => j.status === 'assigned') && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-white" title="Needs your action" />
              )}
            </button>
          ))}
        </div>

        {/* Footer: Back bottom left, My Services bottom right (download History between them on the History tab) */}
        <div className="flex items-center justify-between gap-2 max-[359px]:gap-1 px-4 max-[359px]:px-2 sm:px-5 pt-1 pb-3 bg-white shrink-0">
          <button
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-rich-black/70 hover:text-accent-gold transition-colors py-1.5 px-3 rounded-xl bg-neutral-100 hover:bg-neutral-200 cursor-pointer shrink-0"
          >
            <ArrowLeft size={14} />
            <span>Back</span>
          </button>
          {activeTab === 'history' && historyJobs.length > 0 && (
            <button
              onClick={handleDownloadHistory}
              aria-label="Download history"
              title="Download history"
              className="inline-flex items-center gap-1.5 px-3 max-[359px]:px-2 py-1.5 bg-rich-black hover:bg-black text-white hover:text-accent-gold rounded-full text-[10px] font-bold uppercase tracking-wider shadow-md transition-all active:scale-95 cursor-pointer shrink-0"
            >
              <Download size={13} className="text-accent-gold" />
              <span>History</span>
            </button>
          )}
          <button
            onClick={() => { if (!stopIfHeld()) navigate('/provider-my-services'); }}
            className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider font-extrabold px-2.5 max-[359px]:px-2 py-1.5 rounded-full bg-accent-gold/15 text-accent-gold border border-accent-gold/30 hover:bg-accent-gold/25 cursor-pointer shrink-0"
          >
            <Sparkles size={12} />
            <span>My Services</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** Accept button on an open request. Tailoring also asks when the garments will be ready. */
function AcceptTask({ needsReadyBy, busy, onAccept, onSkip }: {
  needsReadyBy?: boolean;
  busy: boolean;
  onAccept: (readyBy?: string) => void;
  onSkip: () => void;
}) {
  const [readyBy, setReadyBy] = useState('');
  const today = localIsoDate();
  const valid = !needsReadyBy || isValidReadyBy(readyBy, today);

  return (
    <div className="w-full flex flex-col gap-2">
      {needsReadyBy && (
        <label className="flex flex-col gap-1 text-[11px] font-semibold text-rich-black/70">
          Garments ready by
          <input
            type="date"
            min={today}
            value={readyBy}
            onChange={(e) => setReadyBy(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-warm-gray focus:border-accent-gold outline-none text-sm font-bold text-rich-black bg-white"
          />
        </label>
      )}
      {!valid && <p className="text-[11px] text-rich-black/60">Choose the date the garments will be ready.</p>}
      <div className="flex flex-wrap gap-2">
        <CardButton variant="primary" disabled={busy || !valid} onClick={() => onAccept(needsReadyBy ? readyBy : undefined)}>
          Accept
        </CardButton>
        <CardButton disabled={busy} onClick={onSkip}>Not for me</CardButton>
      </div>
    </div>
  );
}

/** Tailoring: book or move a fitting (date and time) while the garments are being worked on. */
function FittingBooker({ current, busy, onBook }: {
  current?: string;
  busy: boolean;
  onBook: (when: string) => void;
}) {
  const [when, setWhen] = useState(current || '');
  const valid = isValidFittingAt(when) && when !== current;
  return (
    <div className="w-full flex flex-col gap-1.5">
      <label className="flex flex-col gap-1 text-[11px] font-semibold text-rich-black/70">
        {current ? `Fitting: ${formatFitting(current)}. Move it?` : 'Need a fitting? Choose a date and time'}
        <input
          type="datetime-local"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-warm-gray focus:border-accent-gold outline-none text-sm font-bold text-rich-black bg-white"
        />
      </label>
      <CardButton disabled={busy || !valid} onClick={() => onBook(when)}>
        {current ? 'Move fitting' : 'Book fitting'}
      </CardButton>
    </div>
  );
}
