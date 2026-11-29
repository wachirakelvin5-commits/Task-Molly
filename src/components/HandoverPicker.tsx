import { HANDOVER_OPTIONS, type Handover } from '../lib/tailoring';

/** Tailoring requests: how the garments get to and from the tailor. Used on both request forms. */
export default function HandoverPicker({ value, onChange }: { value: Handover; onChange: (value: Handover) => void }) {
  const selected = HANDOVER_OPTIONS.find((o) => o.id === value) ?? HANDOVER_OPTIONS[0];
  return (
    <fieldset className="space-y-2">
      <legend className="text-xs font-bold text-rich-black/70 mb-1">How will the garments get to the tailor?</legend>
      <div className="grid grid-cols-3 gap-2">
        {HANDOVER_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
            className={`px-2 py-2.5 rounded-xl border text-[11px] sm:text-xs font-bold leading-tight transition-all cursor-pointer ${
              value === option.id
                ? 'bg-rich-black text-accent-gold border-rich-black'
                : 'bg-white text-rich-black/70 border-warm-gray hover:border-accent-gold'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-rich-black/60 leading-snug">{selected.hint}</p>
    </fieldset>
  );
}
