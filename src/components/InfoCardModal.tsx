import { motion } from 'motion/react';
import RandomFeed from './RandomFeed';
import FunFactsView from './FunFactsView';
import AboutView from './AboutView';
import ContactView from './ContactView';
import TermsView from './TermsView';
import PrivacyView from './PrivacyView';
import { useDeviceType } from '../hooks/useDeviceType';
import type { InfoCard } from '../data/infoCards';

/** The full-screen pop-up for one landing-page placard (Get to Know Us … Fun Facts). Wrap in AnimatePresence. */
export default function InfoCardModal({ card: selectedCard, onClose }: { card: InfoCard; onClose: () => void; key?: string }) {
  const { isPhone, isTablet } = useDeviceType();
  const setSelectedCard = (_: null) => onClose();
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={() => setSelectedCard(null)}
        className="absolute inset-0 bg-rich-black/40 backdrop-blur-sm"
      />
        <motion.div 
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          className={`relative rounded-[2.5rem] shadow-2xl overflow-hidden transition-all duration-300 ${
            selectedCard.title === 'Get to Know Us' ? 'bg-[#D1C7BD]' : 
            selectedCard.title === 'Open Forum' ? 'bg-[#0d0d0d]' :
            'bg-white'
          } ${
            isPhone ? 'w-full h-[90dvh] p-6' : 
            isTablet ? 'w-[90vw] max-w-3xl h-[80dvh] p-8' : 
            'w-[90vw] max-w-5xl h-[80dvh] p-12'
          }`}
        >
        <button 
          onClick={() => setSelectedCard(null)}
          className={`absolute top-4 right-4 md:top-8 md:right-8 transition-colors z-[110] ${
            selectedCard.title === 'Get to Know Us' || selectedCard.title === 'Open Forum' ? 'text-white/60 hover:text-white' : 'text-rich-black/20 hover:text-rich-black'
          }`}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
        <h2 className={`${
          selectedCard.title === 'Get to Know Us' ? 'font-bold text-white' : 
          selectedCard.title === 'Open Forum' ? 'font-light text-accent-gold' :
          'font-light text-[#FF991C]'
        } ${
          isPhone ? 'text-2xl mb-4' : 'text-4xl mb-8'
        }`}>{selectedCard.title}</h2>

        {selectedCard.title === 'Open Forum' ? (
          <div className={`${isPhone ? 'h-[calc(90dvh-4.5rem)] -mb-6' : 'h-[75dvh]'} -mx-6 md:-mx-12`}>
            <RandomFeed />
          </div>
        ) : selectedCard.title === 'Fun Facts' ? (
          <div className={`${isPhone ? 'h-[70dvh]' : 'h-[75dvh]'} -mx-6 md:-mx-12`}>
            <FunFactsView />
          </div>
        ) : selectedCard.title === 'Get to Know Us' ? (
          <div className={`${isPhone ? 'h-[70dvh]' : 'h-[75dvh]'} -mx-6 md:-mx-12`}>
            <AboutView />
          </div>
        ) : selectedCard.title === 'How to reach us' ? (
          <div className={`${isPhone ? 'h-[70dvh]' : 'h-[75dvh]'} -mx-6 md:-mx-12`}>
            <ContactView />
          </div>
        ) : selectedCard.title === 'Terms of Service' ? (
          <div className={`${isPhone ? 'h-[70dvh]' : 'h-[75dvh]'} -mx-6 md:-mx-12`}>
            <TermsView />
          </div>
        ) : selectedCard.title === 'Privacy Policy' ? (
          <div className={`${isPhone ? 'h-[70dvh]' : 'h-[75dvh]'} -mx-6 md:-mx-12`}>
            <PrivacyView />
          </div>
        ) : (
          <>
            <div className="prose prose-sm md:prose-base text-rich-black/70 leading-relaxed max-h-[75dvh] overflow-y-auto pr-2 md:pr-4 whitespace-pre-wrap no-scrollbar">
              {selectedCard.content}
            </div>
            <div className="mt-12 pt-8 border-t border-warm-gray">
              <button 
                onClick={() => setSelectedCard(null)}
                className="bg-rich-black text-white px-8 py-3 rounded-full hover:bg-rich-black/90 transition-colors"
              >
                Close
              </button>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
