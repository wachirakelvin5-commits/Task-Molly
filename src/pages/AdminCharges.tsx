import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Wallet } from 'lucide-react';
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../firebase';
import AdminTaskDetails from '../components/AdminTaskDetails';
import { CHARGE_PAYMENTS, checkCharge } from '../lib/chargePayments';
import { PAY_TO_NUMBER, type ChargePayment } from '../lib/serviceCharge';
import { toDate } from '../lib/requestModel';

const MAX_ROWS = 100;
const STATUS: Record<ChargePayment['status'], { label: string; cls: string }> = {
  submitted: { label: 'To check', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  received: { label: 'Received', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  not_found: { label: 'Not found', cls: 'bg-red-50 text-red-700 border-red-200' },
};

type Payer = { displayName?: string; phone?: string };

/** Admin site → Service charges: M-Pesa codes people entered, to compare with the messages on the phone. */
export default function AdminCharges() {
  const [view, setView] = useState<'submitted' | 'all'>('submitted');
  const [rows, setRows] = useState<ChargePayment[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [payers, setPayers] = useState<Record<string, Payer>>({});
  const [busy, setBusy] = useState('');
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);

  useEffect(() => {
    setRows(null);
    setFailed(false);
    const list = collection(db, CHARGE_PAYMENTS);
    return onSnapshot(
      view === 'submitted' ? query(list, where('status', '==', 'submitted'), limit(MAX_ROWS)) : query(list, orderBy('createdAt', 'desc'), limit(MAX_ROWS)),
      (snap) => setRows(snap.docs
        .map((d) => ({ ...d.data(), code: d.id }) as ChargePayment)
        .sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0))),
      (err) => { console.error('Could not load service charges:', err); setFailed(true); },
    );
  }, [view]);

  // Each person's name and number, read once.
  useEffect(() => {
    for (const uid of Array.from(new Set<string>((rows || []).map((r) => r.payerId)))) {
      if (payers[uid]) continue;
      getDoc(doc(db, 'users', uid))
        .then((s) => setPayers((p) => ({ ...p, [uid]: (s.data() as Payer) || {} })))
        .catch((err) => console.error('Could not load a payer:', err));
    }
  }, [rows]);

  const mark = async (row: ChargePayment, status: ChargePayment['status']) => {
    if (status === 'not_found' && !window.confirm(`No payment with code ${row.code}? They’ll be asked to pay again before they can use the app.`)) return;
    setBusy(row.code);
    try {
      await checkCharge(row.code, status);
      toast.success(status === 'received' ? 'Marked as received' : 'Marked as not found');
    } catch (err) {
      console.error('Could not save the check:', err);
      toast.error('Could not save that. Please try again.');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F0F2F5] p-4 md:p-8 text-rich-black">
      <div className="max-w-4xl mx-auto space-y-5">
        <Link to="/admin-dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-rich-black/60 hover:text-rich-black"><ChevronLeft size={14} /> Dashboard</Link>
        <div>
          <h1 className="text-2xl font-black flex items-center gap-2"><Wallet size={22} className="text-accent-gold" /> Service charges</h1>
          <p className="mt-1 text-sm text-rich-black/60">Compare each code and amount with the M-Pesa messages on {PAY_TO_NUMBER}.</p>
        </div>
        <div className="flex gap-2">
          {([['submitted', 'To check'], ['all', 'All']] as const).map(([id, label]) => (
            <button key={id} onClick={() => setView(id)} className={`px-4 py-2 rounded-xl text-xs font-bold border ${view === id ? 'bg-rich-black text-white border-rich-black' : 'bg-white border-warm-gray'}`}>{label}</button>
          ))}
        </div>

        {failed ? (
          <p className="bg-white rounded-2xl p-6 text-sm text-red-700">Couldn’t load the service charges. If this is the first time, publish the latest Firestore rules.</p>
        ) : !rows ? (
          <p className="text-sm text-rich-black/50">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="bg-white rounded-2xl p-6 text-sm text-rich-black/60">{view === 'submitted' ? 'Nothing to check.' : 'No service charges yet.'}</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.code} className="bg-white rounded-2xl border border-warm-gray p-4 flex flex-wrap items-center gap-x-5 gap-y-3">
                <div className="min-w-[130px]">
                  <p className="font-black tracking-wider select-all">{r.code}</p>
                  <p className="text-sm font-bold">KES {r.amount}</p>
                </div>
                <div className="flex-1 min-w-[160px] text-sm">
                  <p className="font-bold break-words">{payers[r.payerId]?.displayName || '…'} <span className="font-normal text-rich-black/50">({r.side === 'client' ? 'client' : 'provider'})</span></p>
                  <p className="text-xs text-rich-black/60">{payers[r.payerId]?.phone || 'No phone number'} · {toDate(r.createdAt)?.toLocaleString() || ''}</p>
                  <button onClick={() => setOpenTaskId(r.requestId)} className="text-xs font-semibold underline">See the job</button>
                </div>
                <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${STATUS[r.status]?.cls}`}>{STATUS[r.status]?.label}</span>
                <div className="flex gap-2">
                  {r.status !== 'received' && <button disabled={!!busy} onClick={() => mark(r, 'received')} className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-50">Received</button>}
                  {r.status !== 'not_found' && <button disabled={!!busy} onClick={() => mark(r, 'not_found')} className="px-3 py-2 rounded-xl border border-red-300 text-red-700 text-xs font-bold disabled:opacity-50">Not found</button>}
                </div>
              </li>
            ))}
            {rows.length === MAX_ROWS && <li className="text-xs text-rich-black/50">Showing {MAX_ROWS}.</li>}
          </ul>
        )}
      </div>
      {openTaskId && <AdminTaskDetails requestId={openTaskId} onClose={() => setOpenTaskId(null)} />}
    </div>
  );
}
