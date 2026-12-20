import { Outlet, useOutletContext } from 'react-router-dom';
import { ClipboardList, House, MessageSquare, Sparkles, User } from 'lucide-react';
import { UserProfile } from '../types';
import { useProviderJobs } from '../hooks/useProviderJobs';
import AppFrame, { CountBadge } from './AppFrame';
import OnlineSwitch from './OnlineSwitch';

export type ProviderContext = ReturnType<typeof useProviderJobs> & { user: UserProfile };

/** What ProviderLayout shares with the page inside it. */
export const useProviderContext = () => useOutletContext<ProviderContext>();

/** The frame around every signed-in provider page. */
export default function ProviderLayout({ user }: { user: UserProfile }) {
  const jobs = useProviderJobs(user);

  return (
    <AppFrame
      user={user}
      headerExtra={<OnlineSwitch online={jobs.online} onChange={jobs.setOnline} />}
      tabs={[
        { to: '/', label: 'Home', icon: House },
        { to: '/provider-services', label: 'Jobs', icon: ClipboardList, badge: <CountBadge count={jobs.newRequests.length} label="new requests" /> },
        { to: '/provider-my-services', label: 'Services', icon: Sparkles },
        { to: '/forum', label: 'Forum', icon: MessageSquare },
        { to: '/profile', label: 'Profile', icon: User },
      ]}
    >
      <Outlet context={{ user, ...jobs } satisfies ProviderContext} />
    </AppFrame>
  );
}
