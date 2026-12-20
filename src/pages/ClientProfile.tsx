import { ReactNode, useState } from 'react';
import { ChevronRight, FileText, Info, LogOut, MessageCircle, Shield, Sparkles, User } from 'lucide-react';
import BackToHome from '../components/BackToHome';
import { useClientContext } from '../components/ClientLayout';
import EditProfileModal from '../components/EditProfileModal';
import InfoModal, { InfoPage } from '../components/InfoModal';
import UserAvatar from '../components/UserAvatar';
import { signOutClient } from '../lib/signOutClient';

const INFO_ROWS: { page: InfoPage; icon: ReactNode }[] = [
  { page: 'How to reach us', icon: <MessageCircle size={18} /> },
  { page: 'Get to Know Us', icon: <Info size={18} /> },
  { page: 'Fun Facts', icon: <Sparkles size={18} /> },
  { page: 'Terms of Service', icon: <FileText size={18} /> },
  { page: 'Privacy Policy', icon: <Shield size={18} /> },
];

export default function ClientProfile() {
  const { user } = useClientContext();
  const [editOpen, setEditOpen] = useState(false);
  const [infoPage, setInfoPage] = useState<InfoPage | null>(null);

  return (
    <div className="max-w-xl mx-auto px-5 pt-6 pb-8">
      <BackToHome />
      <div className="flex flex-col items-center text-center pt-2 pb-6">
        <UserAvatar user={user} large />
        <h1 className="mt-3 text-2xl font-semibold tracking-tight break-words max-w-full">{user.displayName || 'Your profile'}</h1>
        {user.location && <p className="text-sm text-rich-black/65">{user.location}</p>}
      </div>

      <div className="bg-white border border-warm-gray rounded-2xl divide-y divide-warm-gray/60 overflow-hidden">
        <Row icon={<User size={18} />} label="Edit Profile" onClick={() => setEditOpen(true)} />
        {INFO_ROWS.map(({ page, icon }) => (
          <Row key={page} icon={icon} label={page} onClick={() => setInfoPage(page)} />
        ))}
      </div>

      <div className="mt-4 bg-white border border-red-200 rounded-2xl overflow-hidden">
        <Row icon={<LogOut size={18} />} label="Log out" onClick={signOutClient} danger />
      </div>

      <EditProfileModal isOpen={editOpen} onClose={() => setEditOpen(false)} user={user} />
      {infoPage && <InfoModal page={infoPage} onClose={() => setInfoPage(null)} />}
    </div>
  );
}

function Row({ icon, label, onClick, danger = false }: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
  /** Listed so rows can be rendered in lists (the project has no React type package). */
  key?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full h-14 px-4 flex items-center gap-3.5 text-[15px] font-medium text-left transition-colors cursor-pointer ${danger ? 'text-red-700 hover:bg-red-50' : 'hover:bg-primary-bg'}`}
    >
      <span className={danger ? '' : 'text-[#7d6744]'}>{icon}</span>
      <span className="flex-1">{label}</span>
      {!danger && <ChevronRight size={18} className="text-rich-black/40" />}
    </button>
  );
}
