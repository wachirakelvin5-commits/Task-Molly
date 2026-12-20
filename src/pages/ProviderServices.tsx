import { useEffect, useState } from 'react';
import { Download, Inbox } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import BackToHome from '../components/BackToHome';
import NoRequests from '../components/NoRequests';
import { useProviderContext } from '../components/ProviderLayout';
import RequestCard, { CardButton } from '../components/RequestCard';
import {
  MAX_QUOTE_KES,
  PROVIDER_FEE_RATE,
  acceptRequest,
  bookFitting,
  isValidQuote,
  providerTakeHome,
  takeHomeFor,
  markJobComplete,
  startJob,
  toDate,
  withdrawAcceptance,
} from '../lib/serviceRequests';
import { jobStep } from '../lib/providerJobs';
import { localIsoDate } from '../lib/requestForm';
import { HANDOVER_LABELS, formatFitting, isHandover, isTailoring, isValidFittingAt, isValidReadyBy } from '../lib/tailoring';

type ProviderTab = 'available' | 'active' | 'history';

export default function ProviderServices() {
  const { user, loading, newRequests, activeJobs, historyJobs, busyId, runAction, hideRequest } = useProviderContext();
  // The open tab is in the address, so Home can link straight to the right one.
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab: ProviderTab = tabParam === 'active' || tabParam === 'history' ? tabParam : 'available';
  const setActiveTab = (tab: ProviderTab) => setSearchParams({ tab }, { replace: true });

  // One request is open at a time. It stays open when newer ones arrive, so a price being typed isn't lost.
  const [openId, setOpenId] = useState<string | null>(searchParams.get('request'));
  useEffect(() => {
    if (newRequests.length > 0 && !newRequests.some(r => r.id === openId)) setOpenId(newRequests[0].id);
  }, [newRequests, openId]);

  const completedJobs = historyJobs.filter(j => j.status === 'completed');
  const totalEarnings = completedJobs.reduce((sum, j) => sum + (providerTakeHome(j) ?? 0), 0);

  const handleDownloadHistory = () => {
    if (historyJobs.length === 0) {
      toast.info('No task history to download yet.');
      return;
    }
    try {
      const pdf = new jsPDF() as any;
      pdf.setFontSize(16);
      pdf.text('Task Molly – Provider Task History', 14, 18);
      pdf.setFontSize(9);
      pdf.text(`${user.displayName || 'Service Provider'} • Generated ${new Date().toLocaleString()}`, 14, 25);
      pdf.autoTable({
        startY: 32,
        head: [['Date', 'Service', 'Client', 'Location', 'Earnings (KES)', 'Status']],
        body: historyJobs.map(j => [
          toDate(j.completedAt || j.cancelledAt || j.createdAt)?.toLocaleDateString() || '',
          j.serviceType,
          j.clientName || 'Client',
          j.location || '',
          j.status === 'completed' ? (providerTakeHome(j) ?? 0).toLocaleString() : '—',
          j.status === 'completed' ? 'Completed' : 'Cancelled',
        ]),
        headStyles: { fillColor: [26, 29, 32] },
        styles: { fontSize: 8 },
      });
      pdf.text(`Total earnings: KES ${totalEarnings.toLocaleString()}`, 14, (pdf.lastAutoTable?.finalY || 40) + 10);
      pdf.save('Task-Molly_Provider_History.pdf');
    } catch (err) {
      console.error('Statement PDF error:', err);
      toast.error('Could not download history PDF');
    }
  };

  const renderJobCard = (job: any) => {
    const busy = busyId === job.id;
    const step = jobStep(job);
    const stepButton = step && (
      <CardButton variant="primary" disabled={busy} onClick={() => runAction(job.id, () => (step.kind === 'start' ? startJob(job.id) : markJobComplete(job.id)), step.success)}>
        {step.label}
      </CardButton>
    );
    const client = job.clientName || 'The client';
    const contact = [job.clientPhone, job.specificAddress].filter(Boolean).join(' • ');

    switch (job.status) {
      case 'accepted':
        return (
          <RequestCard key={job.id} request={job} priceField="providerPrice"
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
            <RequestCard key={job.id} request={job} priceField="providerPrice"
              note={<><b>{client}</b> confirmed you. {how}.{contact ? <> Contact: {contact}.</> : null} Tap Garments received once you have them; the client then confirms the handover.</>}>
              {stepButton}
            </RequestCard>
          );
        }
        return (
          <RequestCard key={job.id} request={job} priceField="providerPrice"
            note={<><b>{client}</b> confirmed you for this job.{contact ? <> Contact: {contact}.</> : null} Tap Start when you begin.</>}>
            {stepButton}
          </RequestCard>
        );
      case 'in-progress':
        if (isTailoring(job)) {
          return (
            <RequestCard key={job.id} request={job} priceField="providerPrice"
              note={<>
                Working on <b>{client}</b>'s garments.{contact ? <> Contact: {contact}.</> : null}{' '}
                {job.handoverConfirmedAt ? 'The client confirmed handing them over.' : 'Waiting for the client to confirm they handed them over.'}{' '}
                Book a fitting if you need one, and tap Garments ready when they're done.
              </>}>
              <FittingBooker
                current={typeof job.fittingAt === 'string' ? job.fittingAt : undefined}
                busy={busy}
                onBook={(when) => runAction(job.id, () => bookFitting(job.id, when), `Fitting booked for ${formatFitting(when)}`)}
              />
              {stepButton}
            </RequestCard>
          );
        }
        return (
          <RequestCard key={job.id} request={job} priceField="providerPrice"
            note={<>In progress for <b>{client}</b>.{contact ? <> Contact: {contact}.</> : null} Mark it done when finished – the client then signs off.</>}>
            {stepButton}
          </RequestCard>
        );
      case 'awaiting-confirmation':
        return (
          <RequestCard key={job.id} request={job} priceField="providerPrice"
            note={job.issueReportedAt
              ? <><b>{client}</b> reported an issue with this job. Task Molly support will be in touch.</>
              : <>Waiting for <b>{client}</b> to sign off the completed work.</>} />
        );
      default:
        return <RequestCard key={job.id} request={job} priceField="providerPrice" />;
    }
  };

  const tabs: { id: ProviderTab; label: string; count: number }[] = [
    { id: 'available', label: 'Available', count: newRequests.length },
    { id: 'active', label: 'My Jobs', count: activeJobs.length },
    { id: 'history', label: 'History', count: historyJobs.length },
  ];

  const emptyState = (message: string) => (
    <div className="h-full flex flex-col items-center justify-center text-center gap-3 px-6">
      <Inbox size={32} className="text-accent-gold" />
      <p className="text-sm text-rich-black/65 max-w-xs">{loading ? 'Loading your jobs…' : message}</p>
    </div>
  );

  return (
    <div className="h-full max-w-5xl mx-auto px-5 pt-6 flex flex-col">
      <BackToHome />
      <h1 className="md:mt-3 text-[28px] font-medium tracking-tight leading-tight shrink-0">Tasks & Requests</h1>

      <div className="mt-4 shrink-0 grid grid-cols-3 md:w-[460px] p-1 rounded-full bg-[#f1ece3]">
        {tabs.map(tab => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={active}
              className={`h-11 rounded-full text-sm font-semibold whitespace-nowrap flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${active ? 'bg-rich-black text-white' : 'text-rich-black/70 hover:text-rich-black'}`}
            >
              {tab.label}
              {tab.count > 0 && <span className="text-xs font-medium opacity-70">{tab.count}</span>}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-4">
        {activeTab === 'available' && (
          newRequests.length === 0
            ? <div className="bg-white border border-warm-gray rounded-2xl p-5"><NoRequests /></div>
            : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                {newRequests.map(task => task.id === openId ? (
                  <RequestCard key={task.id} request={task} priceField="providerPrice" badge="Open request"
                    note={<>Posted by <b>{task.clientName || 'a client'}</b>. Set your price and accept; the client then confirms you before the job is yours.</>}>
                    <QuoteAndAccept
                      defaultPrice={Number(task.budget) > 0 ? Math.round(Number(task.budget)) : undefined}
                      needsReadyBy={isTailoring(task)}
                      busy={busyId === task.id}
                      onAccept={async (price, readyBy) => {
                        const accepted = await runAction(task.id, () => acceptRequest(task.id, { uid: user.uid, displayName: user.displayName }, price, readyBy), 'Accepted – waiting for the client to confirm you');
                        if (accepted) setActiveTab('active');
                      }}
                      onSkip={() => hideRequest(task.id)}
                    />
                  </RequestCard>
                ) : (
                  <div key={task.id} className="bg-white border border-warm-gray rounded-2xl p-4 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{task.serviceType || 'Service request'}</p>
                      <p className="text-sm text-rich-black/65 truncate">{task.location || 'Nairobi'}</p>
                      <p className="text-sm text-rich-black/65">{Number(task.budget) > 0 ? `Budget KES ${Number(task.budget).toLocaleString()}` : 'No budget given'}</p>
                    </div>
                    <button
                      onClick={() => setOpenId(task.id)}
                      aria-label={`Set your price for ${task.serviceType || 'this request'}`}
                      className="shrink-0 h-11 px-5 rounded-full border border-warm-gray hover:border-accent-gold text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Set price
                    </button>
                  </div>
                ))}
              </div>
            )
        )}

        {activeTab === 'active' && (
          activeJobs.length === 0
            ? emptyState('No jobs yet. Requests you accept show up here.')
            : <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{activeJobs.map(renderJobCard)}</div>
        )}

        {activeTab === 'history' && (
          historyJobs.length === 0
            ? emptyState('Completed and cancelled jobs will appear here.')
            : (
              <div className="space-y-4">
                <div className="bg-white border border-warm-gray rounded-2xl px-4 py-3.5 flex items-center justify-between gap-4">
                  <span>
                    <span className="block text-lg font-medium tracking-tight">KES {totalEarnings.toLocaleString()}</span>
                    <span className="block text-sm text-rich-black/65">Earned in total, {completedJobs.length} {completedJobs.length === 1 ? 'job' : 'jobs'}</span>
                  </span>
                  <button
                    onClick={handleDownloadHistory}
                    className="shrink-0 h-11 px-5 flex items-center gap-2 border border-warm-gray hover:border-accent-gold rounded-full text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Download size={16} className="text-[#7d6744]" /> Download
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{historyJobs.map(renderJobCard)}</div>
              </div>
            )
        )}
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
