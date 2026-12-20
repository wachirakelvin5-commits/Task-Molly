import { useState } from 'react';
import { UserProfile } from '../types';
import { firstName } from '../lib/clientTasks';

/** The person's photo in a gold ring, or their initial when there is no photo (or it won't load). */
export default function UserAvatar({ user, large = false }: { user: UserProfile; large?: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const photo = user.photoURL && user.photoURL !== failedUrl ? user.photoURL : null;

  return (
    <span className={`block shrink-0 rounded-full border-accent-gold ${large ? 'w-21 h-21 border-3 p-1' : 'w-10 h-10 border-2 p-0.5'}`}>
      {photo ? (
        <img
          src={photo}
          alt=""
          onError={() => setFailedUrl(photo)}
          className="w-full h-full rounded-full object-cover"
          referrerPolicy="no-referrer"
        />
      ) : (
        <span className={`w-full h-full rounded-full bg-accent-gold text-white font-semibold flex items-center justify-center ${large ? 'text-3xl' : 'text-sm'}`}>
          {(firstName(user.displayName) || user.email || 'T').charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}
