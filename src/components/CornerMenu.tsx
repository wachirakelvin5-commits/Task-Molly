import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Compass, FileText, Lightbulb, LogOut, MessageSquare, Phone, Shield, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import InfoCardModal from './InfoCardModal';
import { INFO_CARDS, type InfoCard } from '../data/infoCards';

const ICONS: Record<string, LucideIcon> = {
  'Get to Know Us': Users,
  'How to reach us': Phone,
  'Terms of Service': FileText,
  'Privacy Policy': Shield,
  'Open Forum': MessageSquare,
  'Fun Facts': Lightbulb,
};

// Same row and icon styles as the profile page menu (the original AI Studio design).
const ROW = 'w-full flex items-center justify-between p-2.5 bg-primary-bg hover:bg-accent-gold/5 border border-warm-gray/50 rounded-xl group transition-all duration-300 active:scale-98 cursor-pointer';
const ICON_BOX = 'w-8 h-8 rounded-lg bg-white flex items-center justify-center border border-warm-gray text-accent-gold shadow-sm group-hover:bg-accent-gold/10 group-hover:border-accent-gold/30 transition-all shrink-0';
const LABEL = 'text-[11px] font-black uppercase tracking-wider text-rich-black/70 group-hover:text-rich-black transition-colors text-left';

/**
 * The round button at the bottom right of the profile pages. It opens the landing page's
 * placards (Get to Know Us … Fun Facts) and, last, Log Out, so logging out takes a deliberate tap.
 */
export default function CornerMenu({ onLogout }: { onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [card, setCard] = useState<InfoCard | null>(null);

  useEffect(() => {
    if (!open) setConfirmLogout(false);
  }, [open]);

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="corner-menu-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-primary-bg/60 backdrop-blur-sm"
          />
        )}
      </AnimatePresence>

      <div className="fixed right-4 bottom-5 md:right-8 md:bottom-8 z-50 flex flex-col items-end gap-3">
        <AnimatePresence>
          {open && (
            <motion.nav
              key="corner-menu"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className="w-64 bg-white border border-accent-gold/15 rounded-[2rem] p-3 shadow-[0_15px_40px_rgba(212,175,55,0.12)] flex flex-col gap-1.5 origin-bottom-right"
              aria-label="More from Task Molly"
            >
              {INFO_CARDS.map((c) => {
                const Icon = ICONS[c.title] ?? Lightbulb;
                return (
                  <button key={c.title} onClick={() => { setCard(c); setOpen(false); }} className={ROW}>
                    <div className="flex items-center gap-2.5">
                      <div className={ICON_BOX}><Icon size={15} /></div>
                      <span className={LABEL}>{c.title}</span>
                    </div>
                    <ChevronRight size={14} className="text-rich-black/30 group-hover:text-accent-gold group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                );
              })}

              {confirmLogout ? (
                <div className="p-2.5 bg-red-50/30 border border-red-100 rounded-xl">
                  <p className="text-[11px] font-black uppercase tracking-wider text-red-600/80 mb-2">Log out of Task Molly?</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setConfirmLogout(false)}
                      className="flex-1 py-2 rounded-lg bg-white border border-warm-gray text-[10px] font-black uppercase tracking-wider text-rich-black/70 cursor-pointer"
                    >
                      Stay
                    </button>
                    <button
                      onClick={onLogout}
                      className="flex-1 py-2 rounded-lg bg-red-600 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
                    >
                      Log out
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmLogout(true)}
                  className="w-full flex items-center justify-between p-2.5 bg-red-50/10 hover:bg-red-50/40 border border-red-100 rounded-xl group transition-all duration-300 active:scale-98 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center border border-red-100 text-red-500 shadow-sm group-hover:bg-red-100/50 transition-all shrink-0">
                      <LogOut size={15} />
                    </div>
                    <span className="text-[11px] font-black uppercase tracking-wider text-red-600/80 group-hover:text-red-600 transition-colors text-left">Log out</span>
                  </div>
                  <ChevronRight size={14} className="text-red-300 group-hover:translate-x-0.5 transition-all shrink-0" />
                </button>
              )}
            </motion.nav>
          )}
        </AnimatePresence>

        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'More from Task Molly'}
          className={`w-14 h-14 rounded-full flex items-center justify-center border-4 transition-all active:scale-95 cursor-pointer shadow-[0_15px_40px_rgba(212,175,55,0.18)] ${
            open ? 'bg-accent-gold/10 border-accent-gold text-accent-gold' : 'bg-white border-accent-gold/40 text-accent-gold hover:border-accent-gold'
          }`}
        >
          <Compass size={24} className={`transition-transform duration-300 ${open ? 'rotate-[135deg]' : ''}`} />
        </button>
      </div>

      <AnimatePresence>
        {card && <InfoCardModal key={card.title} card={card} onClose={() => setCard(null)} />}
      </AnimatePresence>
    </>
  );
}
