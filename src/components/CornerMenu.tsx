import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Compass, LogOut } from 'lucide-react';
import InfoCardModal from './InfoCardModal';
import { INFO_CARDS, type InfoCard } from '../data/infoCards';

/**
 * The round button at the bottom right of the dashboards. It opens the landing page's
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
            className="fixed inset-0 z-40 bg-rich-black/20 backdrop-blur-[2px]"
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
              className="w-60 bg-white border border-accent-gold/25 rounded-3xl shadow-2xl p-2 origin-bottom-right"
              aria-label="More from Task Molly"
            >
              {INFO_CARDS.map((c) => (
                <button
                  key={c.title}
                  onClick={() => { setCard(c); setOpen(false); }}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-2xl hover:bg-accent-gold/10 text-left group cursor-pointer"
                >
                  <span className="text-[12px] font-bold text-rich-black/75 group-hover:text-rich-black">{c.title}</span>
                  <ChevronRight size={14} className="text-rich-black/25 group-hover:text-accent-gold" />
                </button>
              ))}
              <div className="my-1 border-t border-warm-gray/70" />
              {confirmLogout ? (
                <div className="px-3 py-2">
                  <p className="text-[12px] font-bold text-rich-black/75 mb-2">Log out of Task Molly?</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setConfirmLogout(false)}
                      className="flex-1 py-2 rounded-xl border border-warm-gray text-[11px] font-black text-rich-black/70 cursor-pointer"
                    >
                      Stay
                    </button>
                    <button
                      onClick={onLogout}
                      className="flex-1 py-2 rounded-xl bg-red-600 text-white text-[11px] font-black cursor-pointer"
                    >
                      Log out
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmLogout(true)}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-2xl hover:bg-red-50 text-left cursor-pointer"
                >
                  <LogOut size={14} className="text-red-500" />
                  <span className="text-[12px] font-bold text-red-600/90">Log out</span>
                </button>
              )}
            </motion.nav>
          )}
        </AnimatePresence>

        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? 'Close menu' : 'More from Task Molly'}
          className={`w-14 h-14 rounded-full flex items-center justify-center shadow-xl border transition-all active:scale-95 cursor-pointer ${
            open ? 'bg-accent-gold text-white border-accent-gold' : 'bg-rich-black text-accent-gold border-accent-gold/30'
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
