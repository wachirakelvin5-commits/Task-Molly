import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { ChevronRight, ClipboardList, LogOut, MessageSquare, Search, User } from 'lucide-react';
import { db } from '../firebase';
import AccountCard from '../components/AccountCard';
import { CountBadge } from '../components/AppFrame';
import { useClientContext } from '../components/ClientLayout';
import EditProfileModal from '../components/EditProfileModal';
import HeroVideo from '../components/HeroVideo';
import { InfoFooter } from '../components/InfoLinks';
import TaskRequestModal from '../components/TaskRequestModal';
import { firstName, homeTasks, needsClientAction, tabForRequest } from '../lib/clientTasks';
import { countOf } from '../lib/randomPosts';
import { STATUS_LABELS, RequestStatus, isRequestExpired, quotedPrice } from '../lib/serviceRequests';
import { signOutUser } from '../lib/signOutUser';

/** One plain line on where a task stands. */
function taskLine(request: any): string {
  const pro = request.providerName || 'A pro';
  if (request.status === 'accepted') {
    const price = quotedPrice(request);
    return price !== null ? `${pro} offered KES ${price.toLocaleString()}` : `${pro} offered to do this`;
  }
  if (request.status === 'awaiting-confirmation' && needsClientAction(request)) return `${pro} says it's done`;
  if (tabForRequest(request) === 'ongoing') {
    return request.scheduledTime ? `${request.scheduledTime} with ${pro}` : `${STATUS_LABELS[request.status as RequestStatus]}: ${pro}`;
  }
  return isRequestExpired(request, Date.now()) ? 'Expired. Repost it to try again' : STATUS_LABELS.pending;
}

const CARD = 'bg-white border border-warm-gray rounded-2xl';

export default function ClientHome() {
  const { user, requests, loading, actionCount } = useClientContext();
  const [requestOpen, setRequestOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [latestPost, setLatestPost] = useState<{ content: string; comments: number } | null>(null);

  // One read of the newest forum post. Home works without it, so a failure only hides the card.
  useEffect(() => {
    let stale = false;
    getDocs(query(collection(db, 'forum'), orderBy('timestamp', 'desc'), limit(1)))
      .then((snapshot) => {
        const post = snapshot.docs[0]?.data();
        if (!stale && post?.content) setLatestPost({ content: String(post.content), comments: countOf(post.commentCount) });
      })
      .catch((err) => console.warn('Could not load the latest forum post:', err));
    return () => { stale = true; };
  }, []);

  const name = firstName(user.displayName);
  const tasks = homeTasks(requests);
  const openCount = requests.filter((request) => tabForRequest(request) !== 'history').length;

  return (
    <div className="min-h-full flex flex-col">
      {/* Takes up whatever the cards leave, so Home fills the screen without scrolling. */}
      <section className="relative flex flex-col items-center justify-center text-center px-5 flex-1 min-h-[146px] md:min-h-[240px] laptop-short:min-h-[200px]">
        <HeroVideo />
        {/* Keeps the words readable over any of the photos. */}
        <div className="absolute inset-0 bg-gradient-to-b from-primary-bg/80 via-primary-bg/70 to-primary-bg" />
        <div className="relative w-full max-w-3xl flex flex-col items-center">
          <p className="text-[15px] leading-5 md:text-[17px] font-medium text-rich-black/80">
            {name ? `Hi ${name}, how can we help you today?` : 'How can we help you today?'}
          </p>
          <h1 className="mt-1 text-[clamp(25px,7.9vw,32px)] whitespace-nowrap phone-roomy:mt-3 phone-roomy:text-[40px] md:mt-3 md:text-[58px] laptop-short:text-[46px] leading-[1.08] tracking-tight text-black">
            You Relax. <span className="phone-roomy:block font-medium text-[#94794f]">Nitakupanga!</span>
          </h1>
          <button
            onClick={() => setRequestOpen(true)}
            className="mt-3 w-full h-14 phone-roomy:mt-6 phone-roomy:h-[62px] md:mt-9 md:h-[78px] laptop-short:mt-5 laptop-short:h-[66px] pl-6 md:pl-9 pr-2 md:pr-2.5 rounded-full bg-white/95 border border-warm-gray hover:border-accent-gold shadow-xl flex items-center justify-between text-base md:text-xl text-rich-black/65 transition-colors cursor-pointer"
          >
            Add your service request
            <span className="w-11 h-11 md:w-14 md:h-14 laptop-short:w-12 laptop-short:h-12 rounded-full bg-accent-gold text-white flex items-center justify-center shrink-0">
              <Search size={22} />
            </span>
          </button>
        </div>
      </section>

      {/* Phones: what's happening now. Moving around is the tab bar's job. */}
      <div className="md:hidden shrink-0 px-5 pb-2.5 phone-tall:pb-5 flex flex-col gap-2.5 phone-tall:gap-3.5">
        <section className={`${CARD} px-4 py-3 phone-tall:py-4`}>
          <div className="flex items-center justify-between mb-1.5 phone-tall:mb-3">
            <h2 className="text-lg leading-7 font-medium tracking-tight">Your tasks</h2>
            {openCount > 1 && <Link to="/tasks" className="text-sm text-rich-black/70 underline underline-offset-4">See all {openCount}</Link>}
          </div>
          {loading ? (
            <p className="text-sm text-rich-black/60">Loading your tasks…</p>
          ) : tasks.length === 0 ? (
            <p className="text-sm text-rich-black/65 leading-relaxed">Nothing on the go. Add a service request above and it will show up here.</p>
          ) : (
            <ul className="divide-y divide-warm-gray/60">
              {tasks.map((request) => (
                <li key={request.id} className="first:pt-0 last:pb-0 py-2 phone-tall:py-3.5 phone-short:nth-[n+2]:border-b-0 phone-short:nth-[n+3]:hidden">
                  <Link to={`/tasks?tab=${tabForRequest(request)}`} className="flex items-center gap-3">
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium truncate">{request.serviceType || 'Service request'}</span>
                      <span className="block text-[13px] phone-tall:text-sm text-rich-black/65 truncate">{taskLine(request)}</span>
                    </span>
                    {needsClientAction(request) ? (
                      <span className="bg-rich-black text-white text-sm font-semibold rounded-full px-5 h-10 phone-tall:h-11 flex items-center">Review</span>
                    ) : (
                      <ChevronRight size={18} className="text-rich-black/40 shrink-0" />
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {latestPost && (
          <Link to="/forum" className={`${CARD} px-4 py-3 phone-tall:py-4 block`}>
            <span className="flex items-center justify-between mb-0.5 phone-tall:mb-2">
              <span className="text-lg font-medium tracking-tight">From the forum</span>
              <ChevronRight size={18} />
            </span>
            <span className="text-[15px] font-medium line-clamp-1 phone-tall:line-clamp-2 break-all">{latestPost.content}</span>
            <span className="block phone-short:hidden phone-tall:mt-1 text-[13px] phone-tall:text-sm text-rich-black/65">{latestPost.comments} {latestPost.comments === 1 ? 'comment' : 'comments'}</span>
          </Link>
        )}
      </div>

      {/* Laptops and tablets: the account cards. */}
      <div className="hidden md:grid shrink-0 grid-cols-4 gap-4 lg:gap-5 px-8 lg:px-14 pb-8 laptop-short:pb-4 relative">
        <AccountCard icon={<User size={20} />} title="Edit Profile" text="Your details and location" onClick={() => setEditOpen(true)} />
        <AccountCard
          icon={<ClipboardList size={20} />}
          title="Tasks & Requests"
          text={actionCount === 0 ? 'See where your jobs stand' : `${actionCount} ${actionCount === 1 ? 'needs' : 'need'} your action`}
          badge={<CountBadge count={actionCount} label="need your action" />}
          to="/tasks"
        />
        <AccountCard icon={<MessageSquare size={20} />} title="Open Forum" text="Ask and share tips" to="/forum" />
        <AccountCard icon={<LogOut size={20} />} title="Log out" text="See you soon" onClick={signOutUser} danger />
      </div>
      <InfoFooter />

      {requestOpen && <TaskRequestModal onClose={() => setRequestOpen(false)} />}
      <EditProfileModal isOpen={editOpen} onClose={() => setEditOpen(false)} user={user} />
    </div>
  );
}
