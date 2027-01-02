import { useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { Phone, Store } from 'lucide-react';
import { toast } from 'sonner';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { PHONE_HELP, tidyPhone } from '../lib/phoneNumber';
import { savePhone } from '../lib/savePhone';
import { syncProviderProfile } from '../lib/providerProfile';
import type { UserProfile } from '../types';

const PUBLIC_PATHS = ['/', '/auth', '/premium', '/request', '/blog'];

/**
 * Asks a signed-in client or provider for a phone number when their account has none: accounts made
 * before sign-up asked for one, or through the Sign In tab. Providers can set their brand name too.
 */
export default function AddPhonePrompt({ user, onSaved }: { user: UserProfile; onSaved: (changes: Partial<UserProfile>) => void }) {
  const { pathname } = useLocation();
  const [phone, setPhone] = useState(user.phone || '');
  const provider = user.role === 'tasker';
  const [brandName, setBrandName] = useState(user.displayName || '');
  const [busy, setBusy] = useState(false);
  if (!['client', 'tasker'].includes(user.role) || tidyPhone(user.phone) || PUBLIC_PATHS.includes(pathname)) return null;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const tidy = tidyPhone(phone);
    if (!tidy) {
      toast.error(PHONE_HELP);
      return;
    }
    const name = brandName.trim();
    if (provider && !name) {
      toast.error('Please enter your brand name');
      return;
    }
    setBusy(true);
    try {
      const newName = provider && name !== user.displayName;
      if (newName) await updateDoc(doc(db, 'users', user.uid), { displayName: name });
      await savePhone(user, tidy);
      if (newName) syncProviderProfile(user.uid).catch((err) => console.warn('Could not update public profile:', err));
      toast.success(provider ? 'Details saved' : 'Phone number saved');
      onSaved({ phone: tidy, ...(newName ? { displayName: name } : {}) });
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
          <h2 id="add-phone-title" className="text-base font-black text-rich-black">{provider ? 'Your brand name and phone number' : 'Add your phone number'}</h2>
          <p className="mt-1 text-xs text-rich-black/60 leading-relaxed">
            {provider
              ? 'Clients see your brand name. Your number is for calls about a job: only the client whose job you accept will see it.'
              : 'So your provider can call you about a job. Only the provider who accepts your request will see it.'}
          </p>
        </div>
        {provider && (
          <div className="relative">
            <Store className="absolute left-4 top-1/2 -translate-y-1/2 text-rich-black/30" size={17} />
            <input
              type="text"
              autoComplete="organization"
              required
              maxLength={60}
              placeholder="Brand name"
              aria-label="Brand name"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full bg-primary-bg border border-warm-gray rounded-2xl py-3.5 pl-12 pr-4 text-sm text-rich-black focus:outline-none focus:border-accent-gold"
            />
          </div>
        )}
        <div className="relative">
          <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-rich-black/30" size={17} />
          <input
            type="tel"
            autoComplete="tel"
            autoFocus
            required
            placeholder="Phone number"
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
          You can change this later under Edit Profile.{' '}
          <button type="button" onClick={() => signOut(auth)} className="font-bold underline cursor-pointer">Sign out</button>
        </p>
      </form>
    </div>
  );
}
