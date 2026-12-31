import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { PAY_TO_NAME, PAY_TO_NUMBER, amountFor, type Side } from '../lib/serviceCharge';

async function copyNumber() {
  try {
    await navigator.clipboard.writeText(PAY_TO_NUMBER);
    toast.success('Number copied. Paste it in M-Pesa → Send Money.');
  } catch {
    toast.info('Press and hold the number to copy it.');
  }
}

/** How much this person pays and where to send it. */
export default function ServiceChargeDetails({ side }: { side: Side }) {
  return (
    <div className="flex flex-col gap-3 text-center">
      <div>
        <p className="text-xs text-rich-black/60">Your service charge for each completed job</p>
        <p className="text-3xl font-black text-rich-black">KES {amountFor(side)}</p>
      </div>
      <div className="rounded-2xl border border-accent-gold/40 bg-accent-gold/5 p-4">
        <p className="text-xs font-bold text-rich-black/70">M-Pesa → Send Money to</p>
        <p className="mt-1 text-2xl font-black tracking-wide text-rich-black select-all">{PAY_TO_NUMBER}</p>
        <p className="text-sm font-bold text-rich-black/70">{PAY_TO_NAME}</p>
        <button
          type="button"
          onClick={copyNumber}
          className="mt-3 inline-flex items-center justify-center gap-2 rounded-full bg-accent-gold px-5 py-2.5 text-xs font-bold text-white active:scale-95 transition-all cursor-pointer"
        >
          <Copy size={14} /> Copy number
        </button>
      </div>
    </div>
  );
}
