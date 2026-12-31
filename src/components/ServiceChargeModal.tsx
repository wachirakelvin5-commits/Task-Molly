import { X } from 'lucide-react';
import ServiceChargeDetails from './ServiceChargeDetails';
import type { Side } from '../lib/serviceCharge';

/** Opened from "Service Charge" in the dashboards' corner menu. */
export default function ServiceChargeModal({ side, onClose }: { side: Side; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] bg-rich-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" aria-labelledby="service-charge-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-sm max-h-[92dvh] overflow-y-auto bg-white rounded-[2rem] border border-warm-gray shadow-2xl p-6 flex flex-col gap-4"
      >
        <button onClick={onClose} aria-label="Close" className="absolute top-4 right-4 p-1 text-rich-black/40 hover:text-rich-black cursor-pointer"><X size={20} /></button>
        <h2 id="service-charge-title" className="text-center text-base font-black text-rich-black">Service Charge</h2>
        <ServiceChargeDetails side={side} />
      </div>
    </div>
  );
}
