import { useState, useEffect } from 'react';
import { UserProfile } from '../types';
import { ArrowLeft, Download, Inbox, Sparkles } from 'lucide-react';
import { db } from '../firebase';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { collection, query, where, onSnapshot, doc } from 'firebase/firestore';
import { buildHistoryPdf } from '../lib/historyPdf';
import ClientContactLine from '../components/ClientContactLine';
import RequestCard, { CardButton } from '../components/RequestCard';
import SwipeDeck from '../components/SwipeDeck';
import {
  MAX_QUOTE_KES,
  PROVIDER_FEE_RATE,
  SERVICE_CATEGORIES,
  acceptRequest,
  bookFitting,
  isValidQuote,
  providerTakeHome,
  takeHomeFor,
  markJobComplete,
  startJob,
  toDate,
  whyNotOffered,
  withdrawAcceptance,
} from '../lib/serviceRequests';
import { localIsoDate } from '../lib/requestForm';
import { HANDOVER_LABELS, formatFitting, isHandover, isTailoring, isValidFittingAt, isValidReadyBy } from '../lib/tailoring';
import { useGoBack } from '../lib/useGoBack';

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
  const goBack = useGoBack('/provider-dashboard');
  const [savedServices, setSavedServices] = useState<string[]>(() => user.services || []);
  const [activeTab, setActiveTab] = useState<ProviderTab>('available');
  const [openRequests, setOpenRequests] = useState<any[]>([]);
  const [myJobs, setMyJobs] = useState<any[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`ignored_tasks_${user.uid}`) || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  // Follow the saved profile (the user prop can be stale after edits, or after an admin
  // approves a verification). Categories are granted by an admin, so only read them here.
  useEffect(() => {
    if (!user.uid) return;
    return onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      const services: string[] = snapshot.data()?.services || [];
      setSavedServices(services);
    }, (err) => console.warn('Could not load provider profile:', err));
  }, [user.uid]);

  // Open requests in this provider's categories. The rules only show a provider requests in a
  // category saved on their record exactly as an admin granted it (an old service name doesn't
  // count), and refuse the whole query if it asks for any other.
  const openRequestCategories = SERVICE_CATEGORIES.filter(c => savedServices.includes(c));
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
      where('status', 'in', [...ACTIVE_STATUSES, ...HISTORY_STATUSES])
    );
    return onSnapshot(q, (snapshot) => {
      setMyJobs(snapshot.docs.map(d => ({ id: d.id, ...d.data() })).sort(byNewest));
    }, (err) => {
      console.warn('Could not list your jobs:', err);
    });
  }, [user.uid]);

  const availableTasks = openRequests.filter(r =>
    !hiddenIds.includes(r.id) && !whyNotOffered(r, user.uid, now)
  );
  const activeJobs = myJobs.filter(j => ACTIVE_STATUSES.includes(j.status));
  const historyJobs = myJobs.filter(j => HISTORY_STATUSES.includes(j.status));
  const completedJobs = historyJobs.filter(j => j.status === 'completed');
  const totalEarnings = completedJobs.reduce((sum, j) => sum + (providerTakeHome(j) ?? 0), 0);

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
        columns: ['Date', 'Service', 'Client', 'Location', 'Earnings (KES)', 'Status'],
        rows: historyJobs.map(j => [
          toDate(j.completedAt || j.cancelledAt || j.createdAt)?.toLocaleDateString() || '',
          j.serviceType,
          j.clientName || 'Client',
          j.location || '',
          j.status === 'completed' ? (providerTakeHome(j) ?? 0).toLocaleString() : '—',
          j.status === 'completed' ? 'Completed' : 'Cancelled',
        ]),
        total: `Total earnings: KES ${totalEarnings.toLocaleString()}`,
      });
      pdf.save('Task-Molly_Provider_History.pdf');
    } catch (err) {
      console.error('Statement PDF error:', err);
      toast.error('Could not download history PDF');
    }
  };

  const renderJobCard = (job: any) => {
    const busy = busyId === job.id;
    const client = job.clientName || 'The client';
    const contact = <ClientContactLine request={job} />;

    switch (job.status) {
      case 'accepted':
        return (
          <RequestCard fill key={job.id} request={job} priceField="providerPrice"
            note={<>Waiting for <b>{client}</b> to confirm you. You'll be notified here once they do.</>}>
            <CardButton variant="danger" disabled={busy} onClick={() => runAction(job.id, () => withdrawAcceptance(job.id), 'You withdrew from this request')}>
              Withdraw
            </CardButton>
          </RequestCard>
        );
      case 'assigned':
        if (isTailoring(job)) {
          const how = isHandover(job.handover) ? HANDOVER_LABELS[job.handover] : 'Handover not set';
          return (
            <RequestCard fill key={job.id} request={job} priceField="providerPrice"
              note={<><b>{client}</b> confirmed you. {how}.{contact} Tap Garments received once you have them; the client then confirms the handover.</>}>
              <CardButton variant="primary" disabled={busy} onClick={() => runAction(job.id, () => startJob(job.id), 'Garments received – the client will confirm the handover')}>
                Garments received
              </CardButton>
            </RequestCard>
          );
        }
        return (
          <RequestCard fill key={job.id} request={job} priceField="providerPrice"
            note={<><b>{client}</b> confirmed you for this job.{contact} Tap Start when you begin.</>}>
            <CardButton variant="primary" disabled={busy} onClick={() => runAction(job.id, () => startJob(job.id), 'Job started')}>
              Start job
            </CardButton>
          </RequestCard>
        );
      case 'in-progress':
        if (isTailoring(job)) {
          return (
            <RequestCard fill key={job.id} request={job} priceField="providerPrice"
              note={<>
                Working on <b>{client}</b>'s garments.{contact}{' '}
                {job.handoverConfirmedAt ? 'The client confirmed handing them over.' : 'Waiting for the client to confirm they handed them over.'}{' '}
                Book a fitting if you need one, and tap Garments ready when they're done.
              </>}>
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
          <RequestCard fill key={job.id} request={job} priceField="providerPrice"
            note={<>In progress for <b>{client}</b>.{contact} Mark it done when finished – the client then signs off.</>}>
            <CardButton variant="primary" disabled={busy} onClick={() => runAction(job.id, () => markJobComplete(job.id), 'Marked as done – waiting for client sign-off')}>
              Mark job complete
            </CardButton>
          </RequestCard>
        );
      case 'awaiting-confirmation':
        return (
          <RequestCard fill key={job.id} request={job} priceField="providerPrice"
            note={job.issueReportedAt
              ? <><b>{client}</b> reported an issue with this job. Task Molly support will be in touch.</>
              : <>Waiting for <b>{client}</b> to sign off the completed work.</>} />
        );
      default:
        return <RequestCard fill key={job.id} request={job} priceField="providerPrice" />;
    }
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

        <div className="flex-1 min-h-0 px-3 sm:px-4 py-3 flex flex-col">
          {activeTab === 'available' && (
            openRequestCategories.length === 0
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
              : availableTasks.length === 0
                ? emptyState(`No open requests in ${openRequestCategories.join(', ')} right now. New ones appear here automatically.`)
                : (
                  <SwipeDeck resetKey="available" items={availableTasks.map(task => (
                      <RequestCard fill key={task.id} request={task} priceField="providerPrice" badge="Open request"
                        note={<>Posted by <b>{task.clientName || 'a client'}</b>. Set your price and accept; the client then confirms you before the job is yours.</>}>
                        <QuoteAndAccept
                          defaultPrice={Number(task.budget) > 0 ? Math.round(Number(task.budget)) : undefined}
                          needsReadyBy={isTailoring(task)}
                          busy={busyId === task.id}
                          onAccept={(price, readyBy) => runAction(task.id, () => acceptRequest(task.id, { uid: user.uid, displayName: user.displayName }, price, readyBy), 'Accepted – waiting for the client to confirm you', 'active')}
                          onSkip={() => hideRequest(task.id)}
                        />
                      </RequestCard>
                    ))} />
                )
          )}

          {activeTab === 'active' && (
            activeJobs.length === 0
              ? emptyState('No jobs yet. Requests you accept show up here.')
              : <SwipeDeck resetKey="active" items={activeJobs.map(renderJobCard)} />
          )}

          {activeTab === 'history' && (
            historyJobs.length === 0
              ? emptyState('Completed and cancelled jobs will appear here.')
              : (
                <div className="h-full flex flex-col gap-2 min-h-0">
                  <div className="bg-white border border-warm-gray rounded-2xl px-4 py-2.5 flex items-center justify-between shrink-0">
                    <span className="text-xs font-bold uppercase tracking-wider text-rich-black/50">
                      {completedJobs.length} completed job{completedJobs.length === 1 ? '' : 's'}
                    </span>
                    <span className="text-sm font-black text-rich-black">KES {totalEarnings.toLocaleString()} earned</span>
                  </div>
                  <div className="flex-1 min-h-0"><SwipeDeck resetKey="history" items={historyJobs.map(renderJobCard)} /></div>
                </div>
              )
          )}
        </div>

        {/* Tabs, within thumb's reach just above the footer */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0 px-3 py-2 bg-white border-t border-warm-gray/60">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-auto justify-center px-2 py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap flex items-center gap-1 shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-rich-black text-white shadow-md'
                  : 'bg-white text-rich-black/60 border border-warm-gray hover:border-accent-gold'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`px-1.5 rounded-full text-[10px] ${activeTab === tab.id ? 'bg-accent-gold text-white font-bold' : 'bg-warm-gray text-rich-black/60'}`}>
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {/* Footer: Back bottom left, My Services bottom right (download History between them on the History tab) */}
        <div className="flex items-center justify-between gap-2 max-[359px]:gap-1 px-4 max-[359px]:px-2 sm:px-5 pt-1 pb-3 bg-white shrink-0">
          <button
            onClick={goBack}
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
            onClick={() => navigate('/provider-my-services')}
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

/** Price box and Accept button on an open request: the provider sets their own price for the job. */
function QuoteAndAccept({ defaultPrice, needsReadyBy, busy, onAccept, onSkip }: {
  defaultPrice?: number;
  /** Tailoring: the tailor also says when the garments will be ready. */
  needsReadyBy?: boolean;
  busy: boolean;
  onAccept: (price: number, readyBy?: string) => void;
  onSkip: () => void;
}) {
  const [value, setValue] = useState(defaultPrice ? String(defaultPrice) : '');
  const [readyBy, setReadyBy] = useState('');
  const price = Number(value);
  const today = localIsoDate();
  const readyByOk = !needsReadyBy || isValidReadyBy(readyBy, today);
  const valid = isValidQuote(price) && readyByOk;
  const feePercent = Math.round(PROVIDER_FEE_RATE * 100);

  return (
    <div className="w-full flex flex-col gap-2">
      <label className="flex flex-col gap-1 text-[11px] font-semibold text-rich-black/70">
        Your price for this job (KES)
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_QUOTE_KES}
          step={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="e.g. 2000"
          className="w-full px-3 py-2 rounded-xl border border-warm-gray focus:border-accent-gold outline-none text-sm font-bold text-rich-black bg-white"
        />
      </label>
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
      <p className="text-[11px] text-rich-black/60">
        {isValidQuote(price) && !readyByOk
          ? 'Choose the date the garments will be ready.'
          : valid
          ? <>You keep <b>KES {takeHomeFor(price).toLocaleString()}</b> after Task Molly's {feePercent}% platform fee (plus VAT on the fee).</>
          : 'Enter a price in whole shillings.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <CardButton variant="primary" disabled={busy || !valid} onClick={() => onAccept(price, needsReadyBy ? readyBy : undefined)}>
          {valid ? `Accept at KES ${price.toLocaleString()}` : 'Accept'}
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
