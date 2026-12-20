import { ReactNode, useState } from 'react';
import { ChevronRight, FileText, Info, MessageCircle, Shield, Sparkles } from 'lucide-react';
import InfoModal, { INFO_PAGES, InfoPage } from './InfoModal';

const ROWS: { page: InfoPage; icon: ReactNode }[] = [
  { page: 'How to reach us', icon: <MessageCircle size={18} /> },
  { page: 'Get to Know Us', icon: <Info size={18} /> },
  { page: 'Fun Facts', icon: <Sparkles size={18} /> },
  { page: 'Terms of Service', icon: <FileText size={18} /> },
  { page: 'Privacy Policy', icon: <Shield size={18} /> },
];

/** The information pages as a footer, for Home on laptops and tablets. */
export function InfoFooter() {
  const [page, setPage] = useState<InfoPage | null>(null);
  return (
    <>
      <footer className="hidden md:flex justify-center gap-8 py-4 laptop-short:py-2.5 border-t border-warm-gray text-sm text-rich-black/65">
        {INFO_PAGES.map((name) => (
          <button key={name} onClick={() => setPage(name)} className="hover:text-rich-black hover:underline underline-offset-4 cursor-pointer">{name}</button>
        ))}
      </footer>
      {page && <InfoModal page={page} onClose={() => setPage(null)} />}
    </>
  );
}

/** The Profile page's menu: the page's own rows, then the information pages. */
export function ProfileMenu({ children }: { children: ReactNode }) {
  const [page, setPage] = useState<InfoPage | null>(null);
  return (
    <>
      <div className="bg-white border border-warm-gray rounded-2xl divide-y divide-warm-gray/60 overflow-hidden">
        {children}
        {ROWS.map((row) => (
          <ProfileRow key={row.page} icon={row.icon} label={row.page} onClick={() => setPage(row.page)} />
        ))}
      </div>
      {page && <InfoModal page={page} onClose={() => setPage(null)} />}
    </>
  );
}

export function ProfileRow({ icon, label, onClick, danger = false }: {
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
