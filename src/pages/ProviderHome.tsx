import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, ClipboardList, LogOut, MessageSquare, Sparkles, User } from 'lucide-react';
import { auth } from '../firebase';
import AccountCard from '../components/AccountCard';
import { CountBadge } from '../components/AppFrame';
import EditProfileModal from '../components/EditProfileModal';
import HeroVideo from '../components/HeroVideo';
import { InfoFooter } from '../components/InfoLinks';
import NoRequests from '../components/NoRequests';
import OnlineSwitch from '../components/OnlineSwitch';
import { useProviderContext } from '../components/ProviderLayout';
import { TaskChatModal } from '../components/TaskChat';
import { scenesForServices } from '../data/servicePhotos';
import { useRequestContact } from '../hooks/useRequestContact';
import { useActiveServices } from '../hooks/useActiveServices';
import { firstName } from '../lib/clientTasks';
import { categoryForService } from '../lib/verificationService';
import { countJobsOn, earnedInMonth, jobStep, jobWhen, nextJob } from '../lib/providerJobs';
import { localIsoDate } from '../lib/requestForm';
import { STATUS_LABELS, RequestStatus, markJobComplete, providerTakeHome, startJob } from '../lib/serviceRequests';

// Slightly see-through, like the landing page's cards, so the photo carries on behind them.
const CARD = 'bg-white/85 backdrop-blur-md border border-warm-gray rounded-2xl px-4 py-3.5 phone-tall:p-4 phone-short:py-2.5 md:p-6 laptop-short:p-4';

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

export default function ProviderHome() {
  const { user, categories, loading, online, setOnline, newRequests, activeJobs, historyJobs, logOut } = useProviderContext();
  const [editOpen, setEditOpen] = useState(false);
  const activeServices = useActiveServices(user.uid, categories);
  const today = localIsoDate();
  const jobsToday = countJobsOn(activeJobs, today);
  const earned = earnedInMonth(historyJobs, new Date());
  const earnedText = `KES ${earned.total.toLocaleString()}`;

  return (
    <div className="min-h-full flex flex-col">
      <div className="px-5 md:px-8 lg:px-14 pb-2.5 phone-tall:pb-4 md:pb-0 grid grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-x-5">
        {/* Photos of the work this provider does, behind the first two rows: the greeting, then the
            next job (with new requests beside it on laptops). They fade out like the landing page's. */}
        <div className="relative row-start-1 row-span-2 col-start-1 col-span-full -mx-5 md:-mx-8 lg:-mx-14 -mb-2 overflow-hidden [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
          <HeroVideo scenes={scenesForServices(activeServices, categories, categoryForService)} />
          {/* Keeps the greeting readable over any of the photos, and ends in the page's own colour. */}
          <div className="absolute inset-0 bg-gradient-to-b from-primary-bg/65 via-primary-bg/25 to-primary-bg" />
        </div>

        {/* Its height takes up whatever the cards leave, so Home fills the screen without scrolling. */}
        <header
          className="relative row-start-1 col-start-1 col-span-full flex items-center md:text-center h-[clamp(72px,100dvh-574px,240px)] phone-tall:h-[clamp(100px,100dvh-728px,240px)] phone-short:h-16 md:h-[clamp(120px,100dvh-790px,230px)] lg:h-[clamp(96px,100dvh-590px,230px)] laptop-short:h-[clamp(84px,100dvh-506px,230px)]"
          style={{ textShadow: '0 0 10px rgba(255,255,255,0.8), 0 0 5px rgba(255,255,255,0.4)' }}
        >
          <div className="flex-1 min-w-0">
            <h1 className="text-[clamp(24px,7.6vw,32px)] md:text-[54px] laptop-short:text-[40px] leading-tight tracking-tight text-black truncate">
              Habari, <span className="font-medium text-[#86693c]">{firstName(user.displayName) || 'Pro'}!</span>
            </h1>
            <p className="text-[15px] leading-6 md:text-[17px] font-medium text-rich-black truncate">
              {loading ? 'Loading your jobs…'
                : categories.length === 0 && activeJobs.length === 0 ? 'Activate a service to get your first job'
                : `${plural(jobsToday, 'job')} today, ${online ? plural(newRequests.length, 'new request') : "and you're offline"}`}
            </p>
          </div>
          <div className="md:hidden shrink-0 ml-1.5 -mr-1.5 pl-3 pr-2 rounded-full bg-white/80 backdrop-blur-md"><OnlineSwitch online={online} onChange={setOnline} /></div>
        </header>

        <NextJob today={today} />

        <section className={`${CARD} relative mt-2.5 phone-tall:mt-3.5 md:mt-0 md:row-start-2 md:col-start-2`}>
          <div className="flex items-center justify-between mb-1.5 phone-tall:mb-3.5 phone-short:mb-1 md:mb-3.5 laptop-short:mb-2">
            <h2 className="text-lg font-medium tracking-tight">New requests</h2>
            {newRequests.length > 1
              ? <Link to="/provider-services" className="text-sm text-rich-black/70 hover:text-rich-black underline underline-offset-4">See all {newRequests.length}</Link>
              : <CountBadge count={newRequests.length} label="new requests" />}
          </div>
          {newRequests.length === 0 ? <NoRequests /> : (
            <ul className="divide-y divide-warm-gray/60">
              {newRequests.slice(0, 2).map((request) => (
                <li key={request.id} className="first:pt-0 last:pb-0 py-2 phone-tall:py-3.5 md:py-3.5 laptop-short:py-2 flex items-center gap-3 phone-short:border-b-0 phone-short:not-first:hidden">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{request.serviceType || 'Service request'}</p>
                    <p className="text-[13px] phone-tall:text-sm md:text-sm text-rich-black/65 truncate">
                      {Number(request.budget) > 0 ? `Budget KES ${Number(request.budget).toLocaleString()}` : 'No budget given'}
                      <TwoLines>{request.location || 'Nairobi'}</TwoLines>
                    </p>
                  </div>
                  <Link
                    to={`/provider-services?request=${request.id}`}
                    aria-label={`Set your price for ${request.serviceType || 'this request'}`}
                    className="shrink-0 h-10 px-4 phone-tall:h-11 phone-tall:px-5 md:h-11 md:px-5 laptop-short:h-10 rounded-full border border-warm-gray hover:border-accent-gold text-sm font-semibold flex items-center transition-colors"
                  >
                    Set price
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Link to="/provider-services?tab=history" className={`${CARD} relative mt-2.5 phone-tall:mt-3.5 md:hidden flex items-center justify-between`}>
          <span className="flex-1 flex items-baseline justify-between gap-2 mr-2 phone-tall:flex-col">
            <span className="text-[17px] phone-tall:text-lg leading-6 font-medium tracking-tight">{earnedText}</span>
            <span className="text-sm text-rich-black/65">Earned this month, {plural(earned.count, 'job')}</span>
          </span>
          <ChevronRight size={18} className="text-rich-black/40" />
        </Link>
      </div>

      {/* Laptops and tablets: the account cards. */}
      <div className="hidden md:grid grid-cols-3 lg:grid-cols-5 gap-4 px-8 lg:px-14 pt-5 pb-8 laptop-short:pt-4 laptop-short:pb-4 mb-auto">
        <AccountCard icon={<ClipboardList size={20} />} title="Tasks & Requests" text={`${earnedText} this month`} badge={<CountBadge count={newRequests.length} label="new requests" />} to="/provider-services" />
        <AccountCard icon={<Sparkles size={20} />} title="My Services" text={categories.length === 0 ? 'Choose what you do' : `Active in ${categories.length} ${categories.length === 1 ? 'category' : 'categories'}`} to="/provider-my-services" />
        <AccountCard icon={<User size={20} />} title="Edit Profile" text="Your details" onClick={() => setEditOpen(true)} />
        <AccountCard icon={<MessageSquare size={20} />} title="Open Forum" text="Ask and share" to="/forum" />
        <AccountCard icon={<LogOut size={20} />} title="Log out" text="See you soon" onClick={logOut} danger />
      </div>
      <InfoFooter />

      <EditProfileModal isOpen={editOpen} onClose={() => setEditOpen(false)} user={user} />
    </div>
  );
}

/** The second part of a detail: on its own line where there is room, otherwise after a comma. */
function TwoLines({ children }: { children: string }) {
  return (
    <>
      <span className="phone-tall:hidden md:hidden">, </span>
      <span className="phone-tall:block phone-tall:truncate md:block md:truncate">{children}</span>
    </>
  );
}

function NextJob({ today }: { today: string }) {
  const { user, loading, activeJobs, busyId, runAction } = useProviderContext();
  const [chatOpen, setChatOpen] = useState(false);
  const job = nextJob(activeJobs);
  const contact = useRequestContact(job);

  if (!job) {
    return (
      <section className={`${CARD} relative row-start-2 col-start-1`}>
        <h2 className="text-lg font-medium tracking-tight mb-2">Next job</h2>
        <p className="text-sm text-rich-black/70 leading-relaxed">{loading ? 'Loading your jobs…' : 'Nothing booked yet. Set your price on a request, and it shows here once the client confirms you.'}</p>
      </section>
    );
  }

  const client = job.clientName || 'The client';
  const step = jobStep(job);
  const keep = providerTakeHome(job);

  return (
    <section className={`${CARD} relative row-start-2 col-start-1`}>
      <div className="flex items-center justify-between gap-3 mb-1.5 phone-tall:mb-3.5 phone-short:mb-0.5 md:mb-3.5 laptop-short:mb-2">
        <h2 className="text-lg font-medium tracking-tight">Next job</h2>
        <span className="rounded-full bg-[#f3ede3] text-[#7d6744] text-[13px] font-semibold px-3 py-1">
          {job.status === 'accepted' ? 'Offer sent' : job.status === 'assigned' ? 'Confirmed' : STATUS_LABELS[job.status as RequestStatus]}
        </span>
      </div>
      <Link to="/provider-services?tab=active" className="block group">
        <span className="block font-medium truncate group-hover:underline underline-offset-4">{job.serviceType || 'Service request'}</span>
        <span className="block text-[13px] phone-tall:text-sm md:text-sm text-rich-black/65 truncate">
          {jobWhen(job, today)}
          <TwoLines>{contact?.address || job.location || 'Nairobi'}</TwoLines>
        </span>
      </Link>
      <p className="mt-1 phone-tall:mt-3 md:mt-3 laptop-short:mt-1.5 text-sm text-rich-black/70 truncate">
        {keep !== null && <>You keep <b className="text-rich-black">KES {keep.toLocaleString()}</b>. </>}
        {job.status === 'accepted' ? `Waiting for ${client} to confirm you.` : job.status === 'assigned' ? `${client} confirmed you.` : `In progress for ${client}.`}
      </p>
      <div className="mt-2.5 phone-tall:mt-4 phone-short:mt-2 md:mt-4 laptop-short:mt-3 flex gap-2.5">
        <button onClick={() => setChatOpen(true)} className="flex-1 h-11 phone-tall:h-12 phone-short:h-10 md:h-12 laptop-short:h-11 px-3 rounded-full border border-warm-gray hover:border-accent-gold text-[15px] font-semibold transition-colors cursor-pointer">
          Message
        </button>
        {step && (
          <button
            disabled={busyId === job.id}
            onClick={() => runAction(job.id, () => (step.kind === 'start' ? startJob(job.id) : markJobComplete(job.id)), step.success)}
            className="flex-1 h-11 phone-tall:h-12 phone-short:h-10 md:h-12 laptop-short:h-11 px-3 rounded-full bg-rich-black hover:bg-black text-white text-[15px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {step.label}
          </button>
        )}
      </div>
      {chatOpen && auth.currentUser && (
        <TaskChatModal
          request={job as { id: string }}
          me={{ uid: user.uid, role: 'provider', name: job.providerName || user.displayName || 'Provider' }}
          otherName={job.clientName || 'Your client'}
          onClose={() => setChatOpen(false)}
        />
      )}
    </section>
  );
}
