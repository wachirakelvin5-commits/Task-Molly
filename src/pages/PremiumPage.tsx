import { useEffect } from 'react';
import { ChevronLeft } from 'lucide-react';
import TaskRequestModal from '../components/TaskRequestModal';
import { useGoBack } from '../lib/useGoBack';

// task-molly premium (the pen + "Premium" at the top left): the same request journey as
// "Request service" on the home page, in premium mode, which adds the "How long" step
// (1, 3, 6 or 12 months and a start date). The page itself doesn't scroll; the journey does.

export default function PremiumPage() {
  const goBack = useGoBack('/');

  useEffect(() => {
    document.title = 'task-molly premium';
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  return (
    <div className="h-[100dvh] overflow-hidden flex flex-col pt-4 md:pt-6 pb-4 bg-primary-bg">
      <div className="shrink-0 px-4 md:px-10 w-full max-w-5xl mx-auto mb-3 flex items-end justify-between gap-4">
        <button type="button" onClick={goBack} className="cursor-pointer inline-flex items-center gap-1 text-sm text-rich-black/60 hover:text-accent-gold transition-colors" aria-label="Back">
          <ChevronLeft size={16} />
          <span className="font-semibold text-rich-black">task-</span><span className="font-light text-accent-gold -ml-1">molly</span>
        </button>
        <div className="text-right leading-none">
          <span className="premium-script text-4xl md:text-5xl">Premium</span>
          <p className="text-[10px] uppercase tracking-[0.25em] font-bold text-rich-black/45 mt-1">Requests for a month +</p>
        </div>
      </div>

      <div className="flex-1 min-h-0 px-3 md:px-10 flex">
        <TaskRequestModal premium layout="page" onClose={goBack} />
      </div>
    </div>
  );
}
