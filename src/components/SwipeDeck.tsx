import { ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * One item per screen, swiped right to left.
 * The counter pill (1 / 3 with arrows) and the dots show there is more to swipe to.
 */
export default function SwipeDeck({ items, resetKey, alwaysShowPosition = false }: {
  items: ReactNode[];
  resetKey?: string;
  /** Show the counter and dots even for a single item (1 / 1), so every tab looks the same. */
  alwaysShowPosition?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const count = items.length;
  const showPosition = count > 1 || (alwaysShowPosition && count === 1);

  // Back to the first item when the list changes (e.g. another tab).
  useEffect(() => {
    setIndex(0);
    if (ref.current) ref.current.scrollLeft = 0;
  }, [resetKey]);

  useEffect(() => {
    if (index > count - 1) setIndex(Math.max(0, count - 1));
  }, [count, index]);

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el || count === 0) return;
    const next = (i + count) % count;
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' });
    setIndex(next);
  };

  const onScroll = () => {
    const el = ref.current;
    if (!el || el.clientWidth === 0) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== index && i >= 0 && i < count) setIndex(i);
  };

  return (
    <div className="h-full flex flex-col min-h-0" data-testid="swipe-deck">
      {showPosition && (
        <div className="flex items-center justify-between px-1 pb-2 shrink-0">
          <span className="text-[10px] font-bold uppercase tracking-wider text-rich-black/40">Swipe for more</span>
          <div className="flex items-center gap-1.5 bg-neutral-100 px-3 py-1.5 rounded-full border border-warm-gray/60">
            <span className="text-[11px] font-black text-rich-black">{index + 1}</span>
            <span className="text-[10px] text-rich-black/40 font-bold">/</span>
            <span className="text-[10px] text-rich-black/40 font-bold">{count}</span>
            <div className="flex items-center gap-1 ml-1.5">
              <button
                onClick={() => goTo(index - 1)}
                className="w-5 h-5 rounded-full hover:bg-white flex items-center justify-center text-rich-black/60 hover:text-rich-black transition-colors cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                disabled={count < 2}
                aria-label="Previous task"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                onClick={() => goTo(index + 1)}
                className="w-5 h-5 rounded-full hover:bg-white flex items-center justify-center text-rich-black/60 hover:text-rich-black transition-colors cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                disabled={count < 2}
                aria-label="Next task"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        ref={ref}
        onScroll={onScroll}
        className="flex-1 min-h-0 flex overflow-x-auto snap-x snap-mandatory no-scrollbar"
        style={{ scrollSnapType: 'x mandatory' }}
      >
        {items.map((item, i) => (
          <div key={i} className="w-full min-w-full max-w-full h-full snap-center shrink-0 px-0.5">
            {item}
          </div>
        ))}
      </div>

      {showPosition && (
        <div className="flex items-center justify-center gap-1.5 pt-2 shrink-0" aria-hidden="true">
          {items.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${i === index ? 'w-5 bg-accent-gold' : 'w-1.5 bg-warm-gray'}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
