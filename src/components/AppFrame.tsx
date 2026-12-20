import { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { House, PenLine } from 'lucide-react';
import { UserProfile } from '../types';
import { firstName } from '../lib/clientTasks';
import UserAvatar from './UserAvatar';

export interface FrameTab {
  to: string;
  label: string;
  icon: typeof House;
  badge?: ReactNode;
}

/** A small count, such as tasks needing action. `label` finishes the sentence for screen readers. */
export function CountBadge({ count, label }: { count: number; label: string }) {
  if (count === 0) return null;
  return (
    <span className="min-w-5 h-5 px-1.5 rounded-full bg-accent-gold text-white text-xs font-semibold flex items-center justify-center">
      {count}
      <span className="sr-only"> {label}</span>
    </span>
  );
}

/**
 * The frame around every signed-in page, for clients and providers: the header, the page itself,
 * and on phones a tab bar within thumb reach. Laptops move around with the cards on Home instead.
 */
export default function AppFrame({ user, tabs, headerExtra, children }: {
  user: UserProfile;
  tabs: FrameTab[];
  /** Shown in the header on laptops and tablets. */
  headerExtra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="h-[100dvh] flex flex-col bg-primary-bg overflow-hidden">
      <header className="shrink-0 relative z-20 grid grid-cols-[1fr_auto_1fr] items-center px-4 md:px-8 h-16 md:h-19 bg-primary-bg border-b border-warm-gray">
        <Link to="/premium" aria-label="task-molly premium" title="task-molly premium" className="justify-self-start p-2 rounded-lg text-accent-gold hover:bg-warm-gray/30 transition-colors">
          <PenLine size={26} className="rotate-[-15deg]" />
        </Link>
        <Link to="/" aria-label="task-molly home" className="text-xl md:text-2xl tracking-tight">
          <span className="font-semibold">task-</span><span className="font-light text-accent-gold">molly</span>
        </Link>
        <div className="justify-self-end flex items-center gap-6">
          {headerExtra && <div className="hidden md:block">{headerExtra}</div>}
          <Link to="/profile" aria-label="Your profile" className="flex items-center gap-3 text-sm font-medium">
            <span className="hidden md:block">{firstName(user.displayName)}</span>
            <UserAvatar user={user} />
          </Link>
        </div>
      </header>

      <main className="flex-1 min-h-0 overflow-y-auto">{children}</main>

      <nav
        aria-label="Main"
        className="md:hidden shrink-0 grid auto-cols-fr grid-flow-col bg-white border-t border-warm-gray pb-[env(safe-area-inset-bottom)]"
      >
        {tabs.map(({ to, label, icon: Icon, badge }) => (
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
              {badge && <span className="absolute -top-2 left-3.5">{badge}</span>}
            </span>
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
