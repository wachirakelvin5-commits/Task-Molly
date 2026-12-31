import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { Phone } from 'lucide-react';
import { toast } from 'sonner';
import { auth } from '../firebase';
import { PHONE_HELP, tidyPhone } from '../lib/phoneNumber';
import { savePhone } from '../lib/savePhone';
import type { UserProfile } from '../types';

const PUBLIC_PATHS = ['/', '/auth', '/premium', '/request', '/blog'];

/**
 * Asks a signed-in client or provider for a phone number when their account has none: right after
 * signing up with Google or Apple, and once for accounts made before the sign-up form asked.
 */
export default function AddPhonePrompt({ user, onSaved }: { user: UserProfile; onSaved: (phone: string) => void }) {
  const { pathname } = useLocation();
  const [phone, setPhone] = useState(user.phone || '');
  const [busy, setBusy] = useState(false);
  if (!['client', 'tasker'].includes(user.role) || tidyPhone(user.phone) || PUBLIC_PATHS.includes(pathname)) return null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const tidy = tidyPhone(phone);
    if (!tidy) {
      toast.error(PHONE_HELP);
      return;
    }
    setBusy(true);
    try {
      await savePhone(user, tidy);
      toast.success('Phone number saved');
      onSaved(tidy);
    } catch (err) {
      console.error('Could not save the phone number:', err);
      toast.error('Could not save your number. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-rich-black/60 flex items-center justify-center p-4">
      <form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="add-phone-title" className="w-full max-w-sm bg-white rounded-[2rem] border border-warm-gray shadow-2xl p-6 flex flex-col gap-4">
        <div className="text-center">
          <h2 id="add-phone-title" className="text-base font-black text-rich-black">Add your phone number</h2>
          <p className="mt-1 text-xs text-rich-black/60 leading-relaxed">
            {user.role === 'tasker'
              ? 'So clients can call you about a job. Only the client whose job you accept will see it.'
              : 'So your provider can call you about a job. Only the provider who accepts your request will see it.'}
          </p>
        </div>
        <div className="relative">
          <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-rich-black/30" size={17} />
          <input
            type="tel"
            autoComplete="tel"
            autoFocus
            required
            placeholder="0712 345 678"
            aria-label="Phone number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full bg-primary-bg border border-warm-gray rounded-2xl py-3.5 pl-12 pr-4 text-sm text-rich-black focus:outline-none focus:border-accent-gold"
          />
        </div>
        <button type="submit" disabled={busy} className="w-full bg-rich-black text-white py-3.5 rounded-full text-xs font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer">
          {busy ? 'Saving…' : 'Save and continue'}
        </button>
        <p className="text-center text-[11px] text-rich-black/50">
          You can change it later under Edit Profile.{' '}
          <button type="button" onClick={() => signOut(auth)} className="font-bold underline cursor-pointer">Sign out</button>
        </p>
      </form>
    </div>
  );
}
