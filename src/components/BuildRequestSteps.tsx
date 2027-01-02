import { ArrowRight, Check } from 'lucide-react';
import { PROVIDER_LIST_SERVICES, type ServiceItem } from '../data/serviceCatalog';
import { chargeNote, servicesLabel } from '../lib/buildRequest';
import type { Handover } from '../lib/tailoring';
import HandoverPicker from './HandoverPicker';
import TimePicker from './TimePicker';

// The extra steps of "Build Your Own Requests", inside the request form (TaskRequestModal.tsx).

const NEXT = 'w-full py-3.5 px-4 rounded-xl bg-rich-black hover:bg-black text-white text-sm font-black tracking-wide transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer';

function NextButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="sticky -bottom-4 sm:-bottom-6 -mx-4 sm:-mx-6 -mb-4 sm:-mb-6 px-4 sm:px-6 pt-3 pb-4 bg-primary-bg border-t border-warm-gray/60">
      <button type="button" onClick={onClick} className={NEXT}>
        <span>{label}</span>
        <ArrowRight size={14} className="text-accent-gold" />
      </button>
    </div>
  );
}

/** Tap every service needed. "Other" is left out: it is a single request with its own name. */
export function PickServices({ picked, onToggle, onNext }: { picked: ServiceItem[]; onToggle: (s: ServiceItem) => void; onNext: () => void }) {
  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      <div className="text-center px-2">
        <h3 className="text-xl sm:text-2xl font-light text-rich-black">What do you need done?</h3>
        <p className="text-xs sm:text-sm text-rich-black/55 mt-1">Tap as many as you like</p>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {PROVIDER_LIST_SERVICES.map((service) => {
          const on = picked.some((s) => s.id === service.id);
          return (
            <button
              key={service.id}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(service)}
              className={`relative flex flex-col items-center gap-2 px-1.5 py-3 rounded-2xl border-[1.5px] text-center transition-all cursor-pointer ${
                on ? 'border-accent-gold bg-accent-gold/10' : 'border-warm-gray bg-white hover:border-accent-gold/60'
              }`}
            >
              {on && (
                <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-accent-gold text-white flex items-center justify-center">
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
              <service.IconComponent size={46} className="shrink-0" />
              <span className="text-[11px] sm:text-xs font-semibold text-rich-black leading-snug">{service.name}</span>
            </button>
          );
        })}
      </div>
      <NextButton label={picked.length ? `Continue with ${servicesLabel(picked.length)}` : 'Continue'} onClick={onNext} />
    </div>
  );
}

/** One box per service, saying what is wanted. */
export function ServiceDetails({ picked, details, onDetail, onRemove, onAdd, handover, onHandover, onNext, boxClass }: {
  picked: ServiceItem[];
  details: Record<string, string>;
  onDetail: (id: string, text: string) => void;
  onRemove: (s: ServiceItem) => void;
  onAdd: () => void;
  handover: Handover;
  onHandover: (h: Handover) => void;
  onNext: () => void;
  boxClass: string;
}) {
  return (
    <div className="space-y-3 max-w-2xl mx-auto">
      {picked.map((service) => (
        <div key={service.id} data-testid="build-service" className="bg-white border border-warm-gray rounded-2xl p-3.5 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2.5">
            <service.IconComponent size={34} className="shrink-0" />
            <h3 className="flex-1 min-w-0 text-left text-sm font-black text-rich-black leading-snug">{service.name}</h3>
            <button type="button" onClick={() => onRemove(service)} aria-label={`Remove ${service.name}`} className="text-xs font-bold text-accent-gold hover:underline shrink-0 py-1 cursor-pointer">
              Remove
            </button>
          </div>
          <textarea
            rows={service.notepad || service.listRequired ? 4 : 2}
            maxLength={2000}
            value={details[service.id] || ''}
            onChange={(e) => onDetail(service.id, e.target.value)}
            placeholder={service.descriptionPrompt || 'Task description'}
            aria-label={`${service.name}: ${service.descriptionPrompt || 'Task description'}`}
            className={`${boxClass} resize-y leading-relaxed`}
          />
          {service.category === 'tailoring' && <HandoverPicker value={handover} onChange={onHandover} />}
        </div>
      ))}
      <button type="button" onClick={onAdd} className="w-full py-3 rounded-xl border-[1.5px] border-dashed border-accent-gold text-accent-gold text-xs sm:text-sm font-bold hover:bg-accent-gold/5 cursor-pointer">
        + Add another service
      </button>
      <NextButton label="Continue" onClick={onNext} />
    </div>
  );
}

/** The time of each service: the one chosen above, unless changed here. And what it will cost. */
export function ServiceTimes({ picked, time, times, onTime }: {
  picked: ServiceItem[];
  time: string;
  times: Record<string, string>;
  onTime: (id: string, time: string) => void;
}) {
  return (
    <>
      {picked.length > 1 && time && (
        <div className="border border-warm-gray rounded-xl px-3.5 py-2.5">
          <p className="text-left text-[11px] text-rich-black/50 mb-1">Need a different time for one? Tap it.</p>
          {picked.map((service) => (
            <div key={service.id} className="flex items-center justify-between gap-3 py-1">
              <span className="min-w-0 text-left text-xs sm:text-sm font-medium text-rich-black leading-snug">{service.name}</span>
              <div className="shrink-0 w-28">
                <TimePicker
                  value={times[service.id] || time}
                  onChange={(t) => onTime(service.id, t)}
                  className="w-full px-3 py-2 bg-primary-bg/50 border border-warm-gray rounded-lg text-xs font-bold text-left"
                />
              </div>
            </div>
          ))}
        </div>
      )}
      <p data-testid="build-charge" className="text-xs text-rich-black/60 text-center leading-relaxed">{chargeNote(picked.length)}</p>
    </>
  );
}
