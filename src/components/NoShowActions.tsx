import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Ban, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '../firebase';
import { accountState, type AccountRecord } from '../lib/accountStatus';
import { apologyMailto } from '../lib/noShow';
import { suspendAccount } from '../lib/suspendAccount';

/** Admin site: what to do about a provider who didn't turn up. Nothing happens until an admin taps. */
export default function NoShowActions({ clientId, providerId, serviceType, taskLabel, otherJobs }: {
  clientId: string;
  providerId: string;
  serviceType: string;
  taskLabel: string;
  /** Jobs the provider still has under way with other clients. */
  otherJobs: string[];
  key?: string;
}) {
  const [client, setClient] = useState<AccountRecord | null>(null);
  const [provider, setProvider] = useState<AccountRecord | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const load = (uid: string) => getDoc(doc(db, 'users', uid)).then((d) => (d.exists() ? ({ ...d.data(), uid } as AccountRecord) : null));
    Promise.all([load(clientId), load(providerId)])
      .then(([c, p]) => {
        if (!active) return;
        setClient(c);
        setProvider(p);
        setLoaded(true);
      })
      .catch((err) => {
        console.error('Could not load the two accounts:', err);
        toast.error('Could not load the accounts for this complaint');
      });
    return () => { active = false; };
  }, [clientId, providerId]);

  if (!loaded) return null;
  const name = provider?.displayName || 'This provider';
  const state = provider ? accountState(provider) : 'closed';

  const suspend = async () => {
    if (!provider) return;
    const others = otherJobs.length ? `\n\nThey also have ${otherJobs.length} other ${otherJobs.length === 1 ? 'job' : 'jobs'} under way (${otherJobs.join(', ')}). Those clients will need another provider.` : '';
    if (!window.confirm(`Suspend ${name}? They can't use Task Molly until you reactivate them in Accounts.${others}`)) return;
    setBusy(true);
    try {
      const fields = await suspendAccount(provider, `Did not turn up for ${serviceType || 'a job'} (${taskLabel})`);
      setProvider({ ...provider, ...fields });
      toast.success(`${name} is suspended`);
    } catch (err) {
      console.error('Suspend failed:', err);
      toast.error('Could not suspend this account');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="no-show-actions" className="bg-white p-4 md:p-6 rounded-2xl md:rounded-3xl border border-warm-gray flex flex-col gap-3">
      <p className="text-xs text-rich-black/60">
        Check the chat or call the provider before you suspend them: this is the client's word only.
        {otherJobs.length > 0 && <> They have {otherJobs.length} other {otherJobs.length === 1 ? 'job' : 'jobs'} under way: {otherJobs.join(', ')}.</>}
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {client?.email ? (
          <a href={apologyMailto(client.email, client.displayName || '', serviceType)} className="flex items-center justify-center gap-2 rounded-xl border border-warm-gray px-4 py-3 text-xs font-bold hover:border-accent-gold">
            <Mail size={14} /> Email apology
          </a>
        ) : (
          <p className="flex items-center justify-center rounded-xl border border-warm-gray px-4 py-3 text-xs text-rich-black/50">No email on file for the client</p>
        )}
        {state === 'active' ? (
          <button type="button" onClick={suspend} disabled={busy} className="flex items-center justify-center gap-2 rounded-xl border border-red-200 text-red-600 px-4 py-3 text-xs font-bold hover:bg-red-50 disabled:opacity-50 cursor-pointer">
            <Ban size={14} /> Suspend provider
          </button>
        ) : (
          <p className="flex items-center justify-center rounded-xl bg-amber-50 text-amber-700 px-4 py-3 text-xs font-bold">{state === 'suspended' ? 'Provider suspended' : 'Provider account closed'}</p>
        )}
      </div>
    </div>
  );
}
