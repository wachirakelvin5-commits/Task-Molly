import { Outlet, useOutletContext } from 'react-router-dom';
import { ClipboardList, House, MessageSquare, User } from 'lucide-react';
import { UserProfile } from '../types';
import { useClientRequests } from '../hooks/useClientRequests';
import { needsClientAction } from '../lib/clientTasks';
import AppFrame, { CountBadge } from './AppFrame';

export interface ClientContext {
  user: UserProfile;
  requests: any[];
  loading: boolean;
  /** How many tasks are waiting for the client to do something. */
  actionCount: number;
}

/** The person's own requests, shared with the page inside ClientLayout or PostedRequests. */
export const useClientContext = () => useOutletContext<ClientContext>();

function useClientPages(user: UserProfile): ClientContext {
  const { requests, loading } = useClientRequests(user);
  return { user, requests, loading, actionCount: requests.filter(needsClientAction).length };
}

/** The frame around every signed-in client page. */
export default function ClientLayout({ user }: { user: UserProfile }) {
  const context = useClientPages(user);

  return (
    <AppFrame
      user={user}
      tabs={[
        { to: '/', label: 'Home', icon: House },
        { to: '/tasks', label: 'Tasks', icon: ClipboardList, badge: <CountBadge count={context.actionCount} label="need your action" /> },
        { to: '/forum', label: 'Forum', icon: MessageSquare },
        { to: '/profile', label: 'Profile', icon: User },
      ]}
    >
      <Outlet context={context} />
    </AppFrame>
  );
}

/** For providers: the Tasks page with requests they posted themselves, inside their own frame. */
export function PostedRequests({ user }: { user: UserProfile }) {
  return <Outlet context={useClientPages(user)} />;
}
