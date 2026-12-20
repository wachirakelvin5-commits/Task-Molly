import { useEffect } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import AboutView from './AboutView';
import ContactView from './ContactView';
import FunFactsView from './FunFactsView';
import PrivacyView from './PrivacyView';
import TermsView from './TermsView';

// The landing page's information cards, for signed-in clients (laptop footer and phone Profile tab).
const INFO_VIEWS = {
  'Get to Know Us': AboutView,
  'How to reach us': ContactView,
  'Terms of Service': TermsView,
  'Privacy Policy': PrivacyView,
  'Fun Facts': FunFactsView,
};

export type InfoPage = keyof typeof INFO_VIEWS;
export const INFO_PAGES = Object.keys(INFO_VIEWS) as InfoPage[];

export default function InfoModal({ page, onClose }: { page: InfoPage; onClose: () => void }) {
  const View = INFO_VIEWS[page];

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6" role="dialog" aria-modal="true" aria-label={page}>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        onClick={onClose}
        className="absolute inset-0 bg-rich-black/40 backdrop-blur-sm"
      />
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-5xl h-[90dvh] md:h-[80dvh] bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between gap-4 pl-6 pr-3 py-3 border-b border-warm-gray shrink-0">
          <h2 className="text-lg font-medium tracking-tight">{page}</h2>
          <button onClick={onClose} aria-label="Close" className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-primary-bg transition-colors cursor-pointer">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <View />
        </div>
      </motion.div>
    </div>
  );
}
