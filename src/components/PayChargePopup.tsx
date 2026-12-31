import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import ServiceChargeDetails from './ServiceChargeDetails';
import HelpOrLogOut from './HelpOrLogOut';
import { submitChargeCode } from '../lib/chargePayments';
import { amountFor, findMpesaCode, type Side, type UnpaidCharge } from '../lib/serviceCharge';

/** Shown over everything until the person enters the M-Pesa code for this job's charge. It can't be closed. */
export default function PayChargePopup({ charge, side, payerId, count, onPaid }: {
  charge: UnpaidCharge;
  side: Side;
  payerId: string;
  /** How many charges this person owes, this one included. */
  count: number;
  onPaid: () => void;
  key?: string;
}) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const found = findMpesaCode(typed);
  // A pasted message shrinks to its code at once, and nothing can be added after the 10 characters.
  const keepCode = (text: string) => findMpesaCode(text) ?? (found && text.toUpperCase().startsWith(found) ? found : text);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!found) return setProblem('We couldn’t find an M-Pesa code. Paste the whole message, or type its first 10 characters.');
    setBusy(true);
    setProblem('');
    try {
      await submitChargeCode(found, charge.job.id, side, payerId);
      toast.success('Thank you! We’ll check your payment code.');
      onPaid();
    } catch (err) {
      console.error('Could not save the payment code:', err);
      setProblem((err as { code?: string })?.code === 'permission-denied'
        ? 'That code has already been used. Check it, or tap Get help.'
        : 'Could not save your code. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-rich-black/70 flex items-center justify-center p-3">
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="pay-charge-title" className="w-full max-w-sm max-h-[96dvh] overflow-y-auto bg-white rounded-[2rem] border border-warm-gray shadow-2xl p-5 flex flex-col gap-3">
        <div className="text-center">
          <h2 id="pay-charge-title" className="text-base font-black text-rich-black">Pay KES {amountFor(side)} to continue</h2>
          <p className="mt-0.5 text-xs text-rich-black/60">
            {charge.job.serviceType || 'Completed job'}{count > 1 ? ` · 1 of ${count} to pay` : ''}
          </p>
        </div>
        {charge.rejectedCode && (
          <p role="alert" className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-xs text-red-800">
            We couldn’t find a payment with code <b>{charge.rejectedCode}</b>. Enter the right code, or tap Get help.
          </p>
        )}
        <ServiceChargeDetails side={side} />
        <label className="flex flex-col gap-1 text-xs font-bold text-rich-black/70">
          Paste your M-Pesa message, or type the code
          <input
            value={typed}
            onChange={(e) => { setTyped(keepCode(e.target.value)); setProblem(''); }}
            maxLength={1000}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="e.g. UA12BC34DE"
            className="w-full bg-primary-bg border border-warm-gray rounded-2xl py-3 px-4 text-center text-base font-bold uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal placeholder:font-normal placeholder:text-sm text-rich-black focus:outline-none focus:border-accent-gold"
          />
        </label>
        {problem && <p role="alert" className="text-xs font-bold text-red-700 text-center">{problem}</p>}
        <button type="submit" disabled={busy} className="w-full bg-rich-black text-white py-3.5 rounded-full text-xs font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer">
          {busy ? 'Saving…' : 'I’ve paid, continue'}
        </button>
        <p className="text-center text-[11px] text-rich-black/60"><HelpOrLogOut /></p>
      </form>
    </div>
  );
}
