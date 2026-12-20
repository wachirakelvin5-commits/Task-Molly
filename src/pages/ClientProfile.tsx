import { useState } from 'react';
import { LogOut, User } from 'lucide-react';
import { useClientContext } from '../components/ClientLayout';
import EditProfileModal from '../components/EditProfileModal';
import { ProfileMenu, ProfileRow } from '../components/InfoLinks';
import ProfileHeader from '../components/ProfileHeader';
import { signOutUser } from '../lib/signOutUser';

export default function ClientProfile() {
  const { user } = useClientContext();
  const [editOpen, setEditOpen] = useState(false);

  return (
    <div className="max-w-xl mx-auto px-5 pt-6 pb-8">
      <ProfileHeader user={user} />
      <ProfileMenu>
        <ProfileRow icon={<User size={18} />} label="Edit Profile" onClick={() => setEditOpen(true)} />
      </ProfileMenu>
      <div className="mt-4 bg-white border border-red-200 rounded-2xl overflow-hidden">
        <ProfileRow icon={<LogOut size={18} />} label="Log out" onClick={signOutUser} danger />
      </div>
      <EditProfileModal isOpen={editOpen} onClose={() => setEditOpen(false)} user={user} />
    </div>
  );
}
