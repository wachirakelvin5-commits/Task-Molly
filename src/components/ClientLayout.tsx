import { Link, NavLink, Outlet, useOutletContext } from 'react-router-dom';
import { ClipboardList, House, MessageSquare, PenLine, User } from 'lucide-react';
import { UserProfile } from '../types';
import { useClientRequests } from '../hooks/useClientRequests';
import { firstName, needsClientAction } from '../lib/clientTasks';
import UserAvatar from './UserAvatar';

export interface ClientContext {
  user: UserProfile;
  requests: any[];
  loading: boolean;
  /** How many tasks are waiting for the client to do something. */
  actionCount: number;
}

/** What ClientLayout shares with the page inside it. */
export const useClientContext = () => useOutletContext<ClientContext>();

const TABS = [
  { to: '/', label: 'Home', icon: House },
  { to: '/tasks', label: 'Tasks', icon: ClipboardList },
  { to: '/forum', label: 'Forum', icon: MessageSquare },
  { to: '/profile', label: 'Profile', icon: User },
];

export function ActionBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="min-w-5 h-5 px-1.5 rounded-full bg-accent-gold text-white text-xs font-semibold flex items-center justify-center">
      {count}
      <span className="sr-only"> need your action</span>
    </span>
  );
}

/**
 * The frame around every signed-in client page: the header, the page itself, and on phones a tab
 * bar within thumb reach. Laptops move around with the cards on Home instead of tabs.
 */
export default function ClientLayout({ user }: { user: UserProfile }) {
  const { requests, loading } = useClientRequests(user);
  const actionCount = requests.filter(needsClientAction).length;
  // Providers only come here to see a request they posted themselves; their own dashboard has the rest.
  const isProvider = user.role === 'tasker';

  return (
    <div className="h-[100dvh] flex flex-col bg-primary-bg overflow-hidden">
      <header className="shrink-0 relative z-20 grid grid-cols-[1fr_auto_1fr] items-center px-4 md:px-8 h-16 md:h-19 bg-primary-bg border-b border-warm-gray">
        <Link to="/premium" aria-label="task-molly premium" title="task-molly premium" className="justify-self-start p-2 rounded-lg text-accent-gold hover:bg-warm-gray/30 transition-colors">
          <PenLine size={26} className="rotate-[-15deg]" />
        </Link>
        <Link to="/" aria-label="task-molly home" className="text-xl md:text-2xl tracking-tight">
          <span className="font-semibold">task-</span><span className="font-light text-accent-gold">molly</span>
        </Link>
        <Link to={isProvider ? '/provider-dashboard' : '/profile'} aria-label="Your profile" className="justify-self-end flex items-center gap-3 text-sm font-medium">
          <span className="hidden md:block">{firstName(user.displayName)}</span>
          <UserAvatar user={user} />
        </Link>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto">
        <Outlet context={{ user, requests, loading, actionCount } satisfies ClientContext} />
      </main>

      {!isProvider && (
        <nav aria-label="Main" className="md:hidden shrink-0 grid grid-cols-4 bg-white border-t border-warm-gray pb-[env(safe-area-inset-bottom)]">
          {TABS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }: { isActive: boolean }) =>
                `flex flex-col items-center justify-center gap-1 h-16 text-xs ${isActive ? 'text-rich-black font-semibold' : 'text-rich-black/60 font-medium'}`
              }
            >
              <span className="relative">
                <Icon size={23} />
                {to === '/tasks' && (
                  <span className="absolute -top-2 left-3.5"><ActionBadge count={actionCount} /></span>
                )}
              </span>
              {label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
