import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { HOURS_OF_DAY } from '../lib/clockTime';

interface TimePickerProps {
  /** "9:00 AM", or empty until one is chosen. */
  value: string;
  onChange: (time: string) => void;
  /** Small words inside the box, before the time. */
  caption?: string;
  /** The form's own look for its boxes. */
  className: string;
}

/** A form box that opens a scrollable list of every hour of the day, on the 12-hour clock. */
export default function TimePicker({ value, onChange, caption, className }: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLButtonElement>(null);
  const startAt = useRef<HTMLButtonElement>(null);

  // Opens at the chosen hour, or at the start of the working day.
  const chosen = value.replace(/:\d\d /, ':00 ');
  const first = HOURS_OF_DAY.includes(chosen) ? chosen : '8:00 AM';

  const close = () => {
    setOpen(false);
    box.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    startAt.current?.scrollIntoView({ block: 'center' });
    startAt.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button ref={box} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${caption || 'Time'}: ${value || 'choose time'}`} className={`${className} cursor-pointer`}>
        {caption && <span className="text-[10px] sm:text-[inherit] text-rich-black/40 shrink-0 leading-tight">{caption}</span>}
        <span className="w-full min-w-0 flex items-center justify-between gap-2">
          <span className={value ? 'text-rich-black' : 'text-rich-black/40'}>{value || 'Choose time'}</span>
          <ChevronDown size={14} className="shrink-0 text-accent-gold" />
        </span>
      </button>

      {open && createPortal(
        <div className="fixed inset-0 z-[120] bg-rich-black/60 flex items-center justify-center p-4" onClick={close}>
          <div role="dialog" aria-modal="true" aria-labelledby="time-picker-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-[18rem] bg-white rounded-[1.75rem] border border-warm-gray shadow-2xl p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between px-1">
              <h2 id="time-picker-title" className="text-sm font-black text-rich-black">Choose time</h2>
              <button type="button" onClick={close} aria-label="Close" className="p-1 text-rich-black/50 hover:text-rich-black cursor-pointer"><X size={18} /></button>
            </div>
            <ul className="max-h-[min(20rem,60dvh)] overflow-y-auto overscroll-contain flex flex-col gap-1">
              {HOURS_OF_DAY.map((hour) => (
                <li key={hour}>
                  <button
                    ref={hour === first ? startAt : undefined}
                    type="button"
                    aria-pressed={hour === value}
                    onClick={() => { onChange(hour); close(); }}
                    className={`w-full py-3 rounded-xl text-sm font-bold text-center cursor-pointer transition-colors ${
                      hour === value ? 'bg-rich-black text-accent-gold' : 'text-rich-black hover:bg-accent-gold/10'
                    }`}
                  >
                    {hour}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
