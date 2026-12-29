import { useEffect, useState, type FormEvent } from 'react';
import { Lock, X } from 'lucide-react';
import { toast } from 'sonner';
import { MIN_PASSPHRASE, WrongPassphraseError, type LockSettings, type OpenLock } from '../lib/documentLock';
import {
  CHECK_OPTIONS, checkFormProblem, countCompletedTasks, loadLockSettings, lockProviderDocuments, markVerified, openOrCreateLock,
  type CheckForm,
} from '../lib/providerCheck';

/**
 * Admin prompt for the document lock:
 * - verify: record what was checked, mark the provider verified and lock their documents
 * - lock: lock documents approved after the provider was verified
 * - unlock: only ask for the passphrase
 */
interface Props {
  mode: 'verify' | 'lock' | 'unlock';
  uid: string;
  name: string;
  admin: string;
  lock: OpenLock | null;
  onLock: (lock: OpenLock) => void;
  onDone: () => void;
  onClose: () => void;
}

const input = 'mt-1 w-full bg-white border border-warm-gray rounded-xl px-3 py-2 text-sm outline-none focus:border-accent-gold';

export default function MarkVerifiedDialog({ mode, uid, name, admin, lock, onLock, onDone, onClose }: Props) {
  const [form, setForm] = useState<CheckForm>({ checks: [], reference: '', fee: '', feeCode: '' });
  const [settings, setSettings] = useState<LockSettings | null | undefined>(undefined);
  const [completed, setCompleted] = useState<number | null>(null);
  const [passphrase, setPassphrase] = useState('');
  const [again, setAgain] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadLockSettings().then(setSettings).catch((err) => {
      console.error('Could not load the document lock:', err);
      setProblem('The document lock couldn’t load. Check your connection, and that the latest database rules are published in Firebase.');
    });
    if (mode === 'verify') countCompletedTasks(uid).then(setCompleted).catch(() => {});
  }, [mode, uid]);

  const firstTime = settings === null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (settings === undefined || busy) return;
    const missing = mode === 'verify' ? checkFormProblem(form) : null;
    if (missing) return setProblem(missing);
    if (!lock && firstTime) {
      if (passphrase.length < MIN_PASSPHRASE) return setProblem(`Use a passphrase of at least ${MIN_PASSPHRASE} characters.`);
      if (passphrase !== again) return setProblem('The two passphrases don’t match.');
      if (!understood) return setProblem('Tick the box to confirm you’ve written the passphrase down.');
    }
    setProblem('');
    setBusy(true);
    let marked = false;
    try {
      const open = lock || (await openOrCreateLock(passphrase, settings));
      onLock(open);
      if (mode === 'verify') {
        await markVerified(uid, form, admin);
        marked = true;
      }
      if (mode !== 'unlock') await lockProviderDocuments(uid, open);
      if (mode === 'verify') toast.success(`${name} is verified and their documents are locked`);
      if (mode === 'lock') toast.success('Documents locked');
      onDone();
    } catch (err) {
      if (err instanceof WrongPassphraseError) {
        setProblem(err.message);
      } else if (marked) {
        console.error('Locking failed:', err);
        toast.error(`${name} is verified, but some documents aren’t locked yet. Tap “Lock documents” to finish.`);
        onDone();
      } else {
        console.error('Document lock failed:', err);
        setProblem('That didn’t save. Check your connection and try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'verify' ? `Mark ${name} as verified` : mode === 'lock' ? 'Lock documents' : 'Open locked documents';

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3" role="dialog" aria-modal="true" aria-label={title}>
      <form onSubmit={submit} className="bg-white rounded-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto p-5 space-y-4 text-sm text-rich-black">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-black break-words min-w-0">{title}</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="p-1 text-rich-black/50 hover:text-rich-black"><X size={18} /></button>
        </div>

        {mode === 'verify' && (
          <>
            {completed !== null && (
              <p className="text-xs text-rich-black/60">{completed} completed {completed === 1 ? 'task' : 'tasks'} on Task Molly so far.</p>
            )}
            <fieldset className="space-y-2">
              <legend className="font-bold mb-1">What did you check?</legend>
              {CHECK_OPTIONS.map((o) => (
                <label key={o.id} className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={form.checks.includes(o.id)}
                    onChange={(e) => setForm({ ...form, checks: e.target.checked ? [...form.checks, o.id] : form.checks.filter((c) => c !== o.id) })}
                  />
                  {o.label}
                </label>
              ))}
            </fieldset>
            <label className="block font-bold">
              ID check reference number
              <input className={`${input} font-normal`} value={form.reference} maxLength={100} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
            </label>
            <fieldset>
              <legend className="font-bold mb-1">Verification fee</legend>
              <div className="flex gap-4">
                {([['paid', 'Paid'], ['not_paid', 'Not paid']] as const).map(([id, label]) => (
                  <label key={id} className="flex items-center gap-2">
                    <input type="radio" name="fee" checked={form.fee === id} onChange={() => setForm({ ...form, fee: id })} /> {label}
                  </label>
                ))}
              </div>
              {form.fee === 'paid' && (
                <label className="block font-bold mt-2">
                  M-Pesa code
                  <input className={`${input} font-normal uppercase`} value={form.feeCode} maxLength={10} onChange={(e) => setForm({ ...form, feeCode: e.target.value })} />
                </label>
              )}
            </fieldset>
          </>
        )}

        {!lock && settings !== undefined && (
          <div className="rounded-xl bg-primary-bg border border-warm-gray p-3 space-y-3">
            <label className="block font-bold">
              {firstTime ? 'Choose a document passphrase' : 'Document passphrase'}
              <input type="password" autoComplete="off" className={`${input} font-normal`} value={passphrase} onChange={(e) => setPassphrase(e.target.value)} />
            </label>
            {firstTime && (
              <>
                <label className="block font-bold">
                  Type it again
                  <input type="password" autoComplete="off" className={`${input} font-normal`} value={again} onChange={(e) => setAgain(e.target.value)} />
                </label>
                <p className="text-xs text-red-700">
                  Every admin uses this one passphrase. If it’s lost, nobody can open the locked documents again, and it can’t be reset.
                </p>
                <label className="flex items-start gap-2 text-xs">
                  <input type="checkbox" className="mt-0.5" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
                  I’ve written it down and kept it somewhere safe.
                </label>
              </>
            )}
          </div>
        )}

        {mode !== 'unlock' && (
          <p className="text-xs text-rich-black/60">
            Their selfie, ID and certificates will be locked. The pro won’t see them in the app either, and will need to send their ID again to add another service.
          </p>
        )}
        {problem && <p role="alert" className="text-xs font-semibold text-red-700">{problem}</p>}

        <button
          type="submit"
          disabled={busy || settings === undefined}
          className="w-full py-2.5 rounded-xl bg-rich-black text-white font-bold disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <Lock size={14} />
          {busy ? 'Working…' : mode === 'verify' ? 'Mark as verified and lock' : mode === 'lock' ? 'Lock documents' : 'Open documents'}
        </button>
      </form>
    </div>
  );
}
