import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, ClipboardList, LogOut, User } from 'lucide-react';
import EditProfileModal from '../components/EditProfileModal';
import { ProfileMenu, ProfileRow } from '../components/InfoLinks';
import OnlineSwitch from '../components/OnlineSwitch';
import ProfileHeader from '../components/ProfileHeader';
import { useProviderContext } from '../components/ProviderLayout';
import { earnedInMonth } from '../lib/providerJobs';

export default function ProviderProfile() {
  const { user, online, setOnline, historyJobs, logOut } = useProviderContext();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const earned = earnedInMonth(historyJobs, new Date());

  return (
    <div className="max-w-xl mx-auto px-5 pt-6 pb-8">
      <ProfileHeader user={user} />
      <div className="mb-4 bg-white border border-warm-gray rounded-2xl divide-y divide-warm-gray/60">
        <div className="px-4 py-3 flex items-center justify-between gap-4">
          <span>
            <span className="block text-[15px] font-medium">New requests</span>
            <span className="block text-sm text-rich-black/65">{online ? "You're taking new jobs" : 'Hidden until you go online'}</span>
          </span>
          <OnlineSwitch online={online} onChange={setOnline} />
        </div>
        <Link to="/provider-services?tab=history" className="px-4 py-3 flex items-center justify-between gap-4">
          <span>
            <span className="block text-[15px] font-medium">KES {earned.total.toLocaleString()}</span>
            <span className="block text-sm text-rich-black/65">Earned this month, {earned.count} {earned.count === 1 ? 'job' : 'jobs'}</span>
          </span>
          <ChevronRight size={18} className="text-rich-black/40" />
        </Link>
      </div>
      <ProfileMenu>
        <ProfileRow icon={<User size={18} />} label="Edit Profile" onClick={() => setEditOpen(true)} />
        <ProfileRow icon={<ClipboardList size={18} />} label="Request a service for yourself" onClick={() => navigate('/tasks')} />
      </ProfileMenu>
      <div className="mt-4 bg-white border border-red-200 rounded-2xl overflow-hidden">
        <ProfileRow icon={<LogOut size={18} />} label="Log out" onClick={logOut} danger />
      </div>
      <EditProfileModal isOpen={editOpen} onClose={() => setEditOpen(false)} user={user} />
    </div>
  );
}
