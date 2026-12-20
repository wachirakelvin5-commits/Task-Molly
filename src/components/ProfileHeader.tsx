import { UserProfile } from '../types';
import BackToHome from './BackToHome';
import UserAvatar from './UserAvatar';

export default function ProfileHeader({ user }: { user: UserProfile }) {
  return (
    <>
      <BackToHome />
      <div className="flex flex-col items-center text-center pt-2 pb-6">
        <UserAvatar user={user} large />
        <h1 className="mt-3 text-2xl font-semibold tracking-tight break-words max-w-full">{user.displayName || 'Your profile'}</h1>
        {user.location && <p className="text-sm text-rich-black/65">{user.location}</p>}
      </div>
    </>
  );
}
