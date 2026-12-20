import { ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { ChevronRight, ClipboardList, LogOut, MessageSquare, Search, User } from 'lucide-react';
import { db } from '../firebase';
import { ActionBadge, useClientContext } from '../components/ClientLayout';
import EditProfileModal from '../components/EditProfileModal';
import HeroVideo from '../components/HeroVideo';
import InfoModal, { INFO_PAGES, InfoPage } from '../components/InfoModal';
import TaskRequestModal from '../components/TaskRequestModal';
import { firstName, homeTasks, needsClientAction, tabForRequest } from '../lib/clientTasks';
import { countOf } from '../lib/randomPosts';
import { STATUS_LABELS, RequestStatus, isRequestExpired, quotedPrice } from '../lib/serviceRequests';
import { signOutClient } from '../lib/signOutClient';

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
const ICON_BOX = 'w-10 h-10 rounded-xl border border-warm-gray bg-primary-bg flex items-center justify-center shrink-0';

export default function ClientHome() {
  const { user, requests, loading, actionCount } = useClientContext();
  const [requestOpen, setRequestOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [infoPage, setInfoPage] = useState<InfoPage | null>(null);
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

  return (
    <div className="min-h-full flex flex-col">
      <section className="relative flex flex-col items-center justify-center text-center px-5 h-[340px] md:h-auto md:min-h-[400px] md:flex-1 shrink-0">
        <HeroVideo />
        {/* Keeps the words readable over any of the photos. */}
        <div className="absolute inset-0 bg-gradient-to-b from-primary-bg/80 via-primary-bg/70 to-primary-bg" />
        <div className="relative w-full max-w-3xl flex flex-col items-center">
          <p className="text-[15px] md:text-[17px] font-medium text-rich-black/80">
            {name ? `Hi ${name}, how can we help you today?` : 'How can we help you today?'}
          </p>
          <h1 className="mt-3 text-[40px] md:text-[58px] leading-[1.08] tracking-tight text-black">
            You Relax. <span className="block md:inline font-medium text-[#94794f]">Nitakupanga!</span>
          </h1>
          <button
            onClick={() => setRequestOpen(true)}
            className="mt-6 md:mt-9 w-full h-[62px] md:h-[78px] pl-6 md:pl-9 pr-2 md:pr-2.5 rounded-full bg-white/95 border border-warm-gray hover:border-accent-gold shadow-xl flex items-center justify-between text-base md:text-xl text-rich-black/65 transition-colors cursor-pointer"
          >
            Add your service request
            <span className="w-[46px] h-[46px] md:w-14 md:h-14 rounded-full bg-accent-gold text-white flex items-center justify-center shrink-0">
              <Search size={22} />
            </span>
          </button>
        </div>
      </section>

      {/* Phones: what's happening now. Moving around is the tab bar's job. */}
      <div className="md:hidden px-5 pb-6 flex flex-col gap-3.5">
        <section className={`${CARD} p-4`}>
          <h2 className="text-lg font-medium tracking-tight mb-3">Your tasks</h2>
          {loading ? (
            <p className="text-sm text-rich-black/60">Loading your tasks…</p>
          ) : tasks.length === 0 ? (
            <p className="text-sm text-rich-black/65 leading-relaxed">Nothing on the go. Add a service request above and it will show up here.</p>
          ) : (
            <ul className="divide-y divide-warm-gray/60">
              {tasks.map((request) => (
                <li key={request.id} className="first:pt-0 last:pb-0 py-3.5">
                  <Link to={`/tasks?tab=${tabForRequest(request)}`} className="flex items-center gap-3">
                    <span className="flex-1 min-w-0">
                      <span className="block font-medium truncate">{request.serviceType || 'Service request'}</span>
                      <span className="block text-sm text-rich-black/65 truncate">{taskLine(request)}</span>
                    </span>
                    {needsClientAction(request) ? (
                      <span className="bg-rich-black text-white text-sm font-semibold rounded-full px-5 py-3">Review</span>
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
          <Link to="/forum" className={`${CARD} p-4 block`}>
            <span className="flex items-center justify-between mb-2">
              <span className="text-lg font-medium tracking-tight">From the forum</span>
              <ChevronRight size={18} />
            </span>
            <span className="text-[15px] font-medium line-clamp-2 break-words">{latestPost.content}</span>
            <span className="block mt-1 text-sm text-rich-black/65">{latestPost.comments} {latestPost.comments === 1 ? 'comment' : 'comments'}</span>
          </Link>
        )}
      </div>

      {/* Laptops and tablets: the account cards. */}
      <div className="hidden md:grid grid-cols-4 gap-4 lg:gap-5 px-8 lg:px-14 pb-8 relative">
        <AccountCard icon={<User size={20} />} title="Edit Profile" text="Your details and location" onClick={() => setEditOpen(true)} />
        <AccountCard
          icon={<ClipboardList size={20} />}
          title="Tasks & Requests"
          text={actionCount === 0 ? 'See where your jobs stand' : `${actionCount} ${actionCount === 1 ? 'needs' : 'need'} your action`}
          badge={<ActionBadge count={actionCount} />}
          to="/tasks"
        />
        <AccountCard icon={<MessageSquare size={20} />} title="Open Forum" text="Ask and share tips" to="/forum" />
        <AccountCard icon={<LogOut size={20} />} title="Log out" text="See you soon" onClick={signOutClient} danger />
      </div>
      <footer className="hidden md:flex justify-center gap-8 py-4 border-t border-warm-gray text-sm text-rich-black/65">
        {INFO_PAGES.map((page) => (
          <button key={page} onClick={() => setInfoPage(page)} className="hover:text-rich-black hover:underline underline-offset-4 cursor-pointer">{page}</button>
        ))}
      </footer>

      {requestOpen && <TaskRequestModal onClose={() => setRequestOpen(false)} />}
      <EditProfileModal isOpen={editOpen} onClose={() => setEditOpen(false)} user={user} />
      {infoPage && <InfoModal page={infoPage} onClose={() => setInfoPage(null)} />}
    </div>
  );
}

function AccountCard({ icon, title, text, badge, to, onClick, danger = false }: {
  icon: ReactNode;
  title: string;
  text: string;
  badge?: ReactNode;
  to?: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  const className = `${CARD} p-5 lg:p-6 text-left flex flex-col w-full transition-all cursor-pointer hover:shadow-lg ${danger ? 'hover:border-red-300' : 'hover:border-accent-gold'}`;
  const content = (
    <>
      <span className="flex items-center justify-between mb-4">
        <span className={`${ICON_BOX} ${danger ? 'text-red-700 border-red-200' : 'text-[#7d6744]'}`}>{icon}</span>
        {badge}
      </span>
      <span className={`block text-lg font-medium tracking-tight ${danger ? 'text-red-700' : ''}`}>{title}</span>
      <span className="block text-sm text-rich-black/65">{text}</span>
    </>
  );
  return to
    ? <Link to={to} className={className}>{content}</Link>
    : <button onClick={onClick} className={className}>{content}</button>;
}
