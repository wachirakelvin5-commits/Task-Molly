import { normalizeClock, type Meridiem } from '../lib/clockTime';

interface TimeEntryProps {
  time: string;
  onTimeChange: (time: string) => void;
  meridiem: Meridiem | null;
  onMeridiemChange: (meridiem: Meridiem) => void;
}

/** A typed 12-hour time with AM / PM buttons. Goes inside a form box, which gives it its border. */
export default function TimeEntry({ time, onTimeChange, meridiem, onMeridiemChange }: TimeEntryProps) {
  return (
    <div className="w-full min-w-0 flex items-center gap-2">
      <input
        type="text"
        required
        value={time}
        onChange={(e) => onTimeChange(e.target.value)}
        onBlur={() => onTimeChange(normalizeClock(time) ?? time)}
        placeholder="e.g. 9:30"
        aria-label="Time"
        autoComplete="off"
        maxLength={7}
        className="flex-1 w-full min-w-0 bg-transparent text-rich-black placeholder:text-rich-black/40 focus:outline-none font-medium"
      />
      <div role="group" aria-label="AM or PM" className="flex shrink-0 rounded-lg border border-warm-gray overflow-hidden bg-white">
        {(['AM', 'PM'] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={meridiem === option}
            onClick={() => onMeridiemChange(option)}
            className={`px-2 py-1 text-[11px] font-black cursor-pointer transition-colors ${
              meridiem === option ? 'bg-rich-black text-accent-gold' : 'text-rich-black/50 hover:text-rich-black'
            }`}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
