import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence, useMotionValue, useAnimationFrame, useTransform, animate } from 'motion/react';
import { Search, MessageCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import TaskRequestModal from '../components/TaskRequestModal';
import HeroVideo from '../components/HeroVideo';
import InfoCardModal from '../components/InfoCardModal';
import { INFO_CARDS, type InfoCard } from '../data/infoCards';

import { useDeviceType } from '../hooks/useDeviceType';
import { useSwipe } from '../hooks/useSwipe';

interface LandingPageProps {
  setHideNavbar: (hide: boolean) => void;
}

export default function LandingPage({ setHideNavbar }: LandingPageProps) {
  const { isPhone, isTablet, isLaptop } = useDeviceType();
  const [selectedCard, setSelectedCard] = useState<InfoCard | null>(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const isAnyModalOpen = isTaskModalOpen;
  // x is the raw, unbounded offset; displayX wraps it so the tripled card list loops seamlessly.
  const x = useMotionValue(0);
  const [isPaused, setIsPaused] = useState(false);
  const pauseTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dragStartXRef = useRef(0);
  const CARD_WIDTH = 284; // 260px width + 24px gap
  const TOTAL_WIDTH = 1704; // 6 cards * 284px
  const displayX = useTransform(x, (v) => (((v % TOTAL_WIDTH) + TOTAL_WIDTH) % TOTAL_WIDTH) - TOTAL_WIDTH);

  useAnimationFrame((_, delta) => {
    if (!isPaused) {
      x.set(x.get() - delta * 0.05); // Speed adjustment
    }
  });

  const handleManualScroll = (direction: 'left' | 'right') => {
    setIsPaused(true);
    if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);

    const currentX = x.get();
    const targetX = direction === 'left' ? currentX + CARD_WIDTH : currentX - CARD_WIDTH;

    animate(x, targetX, {
      type: "spring",
      stiffness: 300,
      damping: 30,
    });

    pauseTimeoutRef.current = setTimeout(() => {
      setIsPaused(false);
    }, 3000);
  };

  // Swipe left/right with a finger or mouse. Auto-play stops while held and
  // picks up again as soon as the cards settle after letting go.
  const swipeHandlers = useSwipe({
    onStart: () => {
      if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);
      x.stop();
      setIsPaused(true);
      dragStartXRef.current = x.get();
    },
    onMove: (dx) => {
      x.set(dragStartXRef.current + dx);
    },
    onEnd: (velocity) => {
      // Carry the flick a little further, then line up on the nearest card.
      const projected = x.get() + velocity * 200;
      const targetX = Math.round(projected / CARD_WIDTH) * CARD_WIDTH;
      animate(x, targetX, {
        type: "spring",
        stiffness: 300,
        damping: 30,
        velocity: velocity * 1000,
        onComplete: () => setIsPaused(false),
      });
    },
  });

  useEffect(() => {
    setHideNavbar(isAnyModalOpen);
  }, [isAnyModalOpen, setHideNavbar]);

  useEffect(() => {
    return () => {
      if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedCard(null);
      }
    };
    if (selectedCard) {
      window.addEventListener('keydown', handleEscape);
    }
    return () => window.removeEventListener('keydown', handleEscape);
  }, [selectedCard]);


  return (
    <div className="relative h-[100dvh] overflow-hidden bg-white">
      {/* Hero Section */}
      <div className="relative h-full flex flex-col items-center justify-center px-6 overflow-hidden">
        <HeroVideo />

        {/* Tagline - Positioned near the top navbar */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
          className="absolute top-[100px] z-10 text-center w-full"
        >
          <h1 
            className="text-[46px] md:text-[58px] font-normal tracking-tight leading-tight text-[#000000]"
            style={{ 
              textShadow: '0 0 10px rgba(255,255,255,0.8), 0 0 5px rgba(255,255,255,0.4)' 
            }}
          >
            <span className="relative left-2 md:left-4">You Relax.</span> <span className="text-accent-gold" style={{ WebkitTextStroke: '1px black', paintOrder: 'stroke fill' }}>
              Nitakupanga!
            </span>
          </h1>
          {/* What task-molly does. No room for it on a phone held sideways. */}
          <p
            className="mx-auto mt-3 px-6 max-w-lg text-[15px] md:text-base leading-snug text-rich-black [@media(max-height:500px)]:hidden"
            style={{ textShadow: '0 0 8px #fff, 0 0 4px #fff, 0 0 2px #fff' }}
          >
            <strong className="font-semibold">Busy? Hand over your to-do list.</strong>
            <br />
            Checked pros clean, cook, fix, shop and run errands for you.
          </p>
        </motion.div>

        {/* Concierge Section - Centered in the page */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="relative z-10 text-center max-w-4xl w-full [@media(min-height:501px)_and_(max-height:720px)]:mt-28"
        >
          {/* Task Request Search Bar with Blurred Placeholder and Cursor */}
          <div className="relative max-w-2xl mx-auto group">
            <div className="relative">
              <input 
                type="text" 
                className="w-full bg-white/60 backdrop-blur-md border border-warm-gray rounded-full px-10 py-6 text-xl focus:outline-none focus:border-accent-gold transition-all shadow-2xl group-hover:shadow-accent-gold/20 cursor-pointer"
                onClick={() => setIsTaskModalOpen(true)}
                aria-label="Add your service request"
                readOnly
              />
              {/* Custom Placeholder with Blur and Cursor */}
              <div 
                className="absolute inset-0 flex items-center px-10 pointer-events-none"
              >
                <motion.div
                  animate={{ opacity: [1, 0] }}
                  transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
                  className="w-[2px] h-7 bg-accent-gold mr-1"
                />
                <span className="text-xl text-rich-black/40 blur-[1.5px] select-none">
                  Add your service request
                </span>
              </div>
            </div>
            <button 
              className="absolute right-4 top-1/2 -translate-y-1/2 bg-accent-gold text-white p-4 rounded-full hover:scale-105 transition-transform shadow-lg cursor-pointer"
              onClick={() => setIsTaskModalOpen(true)}
              aria-label="Add your service request"
            >
              <Search size={24} />
            </button>
          </div>

          <AnimatePresence>
            {isTaskModalOpen && (
              <TaskRequestModal onClose={() => setIsTaskModalOpen(false)} />
            )}
          </AnimatePresence>
        </motion.div>

        {/* Info Cards - Integrated into the bottom of the screen */}
        {!isAnyModalOpen && (
          <div className="absolute bottom-0 left-0 right-0 py-12 overflow-hidden bg-gradient-to-t from-white via-white/80 to-transparent group/carousel">
            {/* Navigation Arrows */}
            <button 
              onClick={() => handleManualScroll('left')}
              className="absolute left-4 top-1/2 -translate-y-1/2 z-20 w-12 h-12 flex items-center justify-center bg-white/80 backdrop-blur-md border border-warm-gray rounded-full text-rich-black hover:text-accent-gold hover:border-accent-gold transition-all opacity-0 group-hover/carousel:opacity-100 shadow-lg"
              aria-label="Scroll Left"
            >
              <ChevronLeft size={24} />
            </button>
            <button 
              onClick={() => handleManualScroll('right')}
              className="absolute right-4 top-1/2 -translate-y-1/2 z-20 w-12 h-12 flex items-center justify-center bg-white/80 backdrop-blur-md border border-warm-gray rounded-full text-rich-black hover:text-accent-gold hover:border-accent-gold transition-all opacity-0 group-hover/carousel:opacity-100 shadow-lg"
              aria-label="Scroll Right"
            >
              <ChevronRight size={24} />
            </button>

            <div
              className="relative flex touch-pan-y select-none cursor-grab active:cursor-grabbing"
              {...swipeHandlers}
            >
              <motion.div 
                style={{ x: displayX }}
                className="flex gap-6 whitespace-nowrap px-4"
              >
                {[...INFO_CARDS, ...INFO_CARDS, ...INFO_CARDS].map((card, i) => (
                  <button 
                    key={`${card.title}-${i}`}
                    onClick={() => setSelectedCard(card)}
                    className="flex-shrink-0 w-[260px] p-6 border border-warm-gray bg-white/90 hover:border-accent-gold hover:shadow-xl rounded-2xl transition-all text-left group backdrop-blur-sm"
                  >
                    <h3 className="text-lg font-medium mb-1 group-hover:text-accent-gold transition-colors">{card.title}</h3>
                    <p className="text-[10px] text-rich-black/40 uppercase tracking-[0.2em]">Learn More</p>
                  </button>
                ))}
              </motion.div>
            </div>
          </div>
        )}
      </div>

      {/* Info Modal */}
      <AnimatePresence>
        {selectedCard && <InfoCardModal card={selectedCard} onClose={() => setSelectedCard(null)} />}
      </AnimatePresence>
    </div>
  );
}
