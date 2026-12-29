import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban, ChevronLeft, FileCheck2, Mail, Phone, RefreshCw, RotateCcw, Search, ShieldCheck, Trash2, Users, X,
} from 'lucide-react';
import { collection, deleteField, doc, getDocs, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { toast } from 'sonner';
import { auth, db } from '../firebase';
import { VERIFICATIONS } from '../lib/verificationService';
import { PROVIDER_PROFILES } from '../lib/providerProfile';
import { deleteProviderCheck } from '../lib/providerCheck';
import { ADMIN_EMAILS } from '../lib/admin';
import {
  ACTIVE_TASK_STATUSES, AccountRecord, AccountState, accountState, closedAccountStub, matchesSearch,
  suspendFields, verificationCounts,
} from '../lib/accountStatus';

/**
 * Admin site → Accounts: every service provider and customer, with suspend, reactivate and
 * close (delete) actions. Approving a provider happens per service on Provider verifications;
 * this page links there for anyone waiting.
 *
 * Reads: the users collection and the verification records once when the page opens (and on
 * Refresh), not a live listener, to stay well inside the Spark plan's daily reads.
 */

type Kind = 'tasker' | 'client';
type StateFilter = 'all' | AccountState | 'waiting';
type Pending = { action: 'suspend' | 'delete'; user: AccountRecord } | null;

const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const reviewer = () => auth.currentUser?.email || 'admin';
const isAdminAccount = (u: AccountRecord) => u.role === 'admin' || ADMIN_EMAILS.includes((u.email || '').toLowerCase());

const STATE_BADGE: Record<AccountState, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  suspended: { label: 'Suspended', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  closed: { label: 'Closed', cls: 'bg-gray-100 text-gray-500 border-gray-200' },
};

export default function AdminAccounts() {
  const [users, setUsers] = useState<AccountRecord[]>([]);
  const [verifs, setVerifs] = useState<{ uid: string; status: string }[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [kind, setKind] = useState<Kind>('tasker');
  const [stateFilter, setStateFilter] = useState<StateFilter>('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  const load = useCallback(async () => {
    setLoaded(false);
    try {
      const [u, v] = await Promise.all([getDocs(collection(db, 'users')), getDocs(collection(db, VERIFICATIONS))]);
      setUsers(u.docs.map((d) => ({ ...(d.data() as AccountRecord), uid: d.id })));
      setVerifs(v.docs.map((d) => ({ uid: String(d.data().uid || ''), status: String(d.data().status || '') })));
    } catch (err) {
      console.error('Could not load accounts:', err);
      toast.error('Could not load accounts');
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => verificationCounts(verifs), [verifs]);
  const waiting = (u: AccountRecord) => (counts.get(u.uid)?.pending || 0) > 0;

  const ofKind = useMemo(
    () => users.filter((u) => (kind === 'tasker' ? u.role === 'tasker' : u.role !== 'tasker')),
    [users, kind],
  );

  const shown = useMemo(
    () =>
      ofKind
        .filter((u) =>
          stateFilter === 'all'
            ? accountState(u) !== 'closed'
            : stateFilter === 'waiting'
              ? waiting(u) && accountState(u) !== 'closed'
              : accountState(u) === stateFilter,
        )
        .filter((u) => matchesSearch(u, search))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ofKind, stateFilter, search, counts],
  );

  const filterCounts = useMemo(() => {
    const c = { all: 0, active: 0, suspended: 0, closed: 0, waiting: 0 };
    for (const u of ofKind) {
      const s = accountState(u);
      c[s]++;
      if (s !== 'closed') {
        c.all++;
        if (waiting(u)) c.waiting++;
      }
    }
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ofKind, counts]);

  const filters: { id: StateFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    ...(kind === 'tasker' ? [{ id: 'waiting' as const, label: 'Waiting for approval' }] : []),
    { id: 'active', label: 'Active' },
    { id: 'suspended', label: 'Suspended' },
    { id: 'closed', label: 'Closed' },
  ];

  const patchLocal = (uid: string, next: AccountRecord) => setUsers((list) => list.map((u) => (u.uid === uid ? next : u)));

  const suspend = async (user: AccountRecord, reason: string) => {
    setBusyId(user.uid);
    try {
      const fields = suspendFields(reason, reviewer());
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid), fields);
      // Take a provider out of what clients can see until they're reactivated.
      if (user.role === 'tasker') batch.delete(doc(db, PROVIDER_PROFILES, user.uid));
      await batch.commit();
      patchLocal(user.uid, { ...user, ...fields });
      toast.success(`${user.displayName || 'Account'} is suspended`);
    } catch (err) {
      console.error('Suspend failed:', err);
      toast.error('Could not suspend this account');
    } finally {
      setBusyId(null);
    }
  };

  const reactivate = async (user: AccountRecord) => {
    setBusyId(user.uid);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', user.uid), {
        suspended: deleteField(),
        suspendedAt: deleteField(),
        suspendedBy: deleteField(),
        suspendReason: deleteField(),
      });
      if (user.role === 'tasker') {
        batch.set(doc(db, PROVIDER_PROFILES, user.uid), {
          uid: user.uid,
          name: String(user.displayName || 'Provider').slice(0, 100),
          photo: /^https?:\/\//.test(String(user.photoURL || '')) ? String(user.photoURL).slice(0, 1000) : '',
          services: Array.isArray(user.services) ? user.services : [],
          isOnline: false,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      const { suspended, suspendedAt, suspendedBy, suspendReason, ...rest } = user;
      patchLocal(user.uid, rest);
      toast.success(`${user.displayName || 'Account'} is active again`);
    } catch (err) {
      console.error('Reactivate failed:', err);
      toast.error('Could not reactivate this account');
    } finally {
      setBusyId(null);
    }
  };

  const closeAccount = async (user: AccountRecord) => {
    setBusyId(user.uid);
    try {
      const [asClient, asProvider] = await Promise.all([
        getDocs(query(collection(db, 'serviceRequests'), where('clientId', '==', user.uid))),
        getDocs(query(collection(db, 'serviceRequests'), where('providerId', '==', user.uid))),
      ]);
      const tasks = [...asClient.docs, ...asProvider.docs];
      const active = tasks.filter((t) => (ACTIVE_TASK_STATUSES as readonly string[]).includes(t.data().status));
      if (active.length > 0) {
        toast.error(
          `${user.displayName || 'This person'} has ${active.length} task${active.length === 1 ? '' : 's'} in progress. ` +
            'Finish or cancel them in Live operations first, or suspend the account instead.',
        );
        return;
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'users', user.uid), closedAccountStub(user, reviewer()));
      if (user.role === 'tasker') batch.delete(doc(db, PROVIDER_PROFILES, user.uid));
      const theirVerifs = await getDocs(query(collection(db, VERIFICATIONS), where('uid', '==', user.uid)));
      theirVerifs.docs.forEach((d) => batch.delete(d.ref));
      // Their open requests can't be taken any more.
      asClient.docs
        .filter((t) => t.data().status === 'pending')
        .forEach((t) => batch.update(t.ref, { status: 'cancelled', cancelledAt: serverTimestamp(), updatedAt: serverTimestamp() }));
      await batch.commit();
      if (user.role === 'tasker') {
        await deleteProviderCheck(user.uid).catch((err) => {
          console.warn('Could not remove the verification check record:', err);
          if (user.docsVerifiedAt) toast.warning('The account is closed, but its verification check record is still saved.');
        });
      }

      patchLocal(user.uid, closedAccountStub(user, reviewer()) as AccountRecord);
      setVerifs((list) => list.filter((v) => v.uid !== user.uid));
      toast.success('Account closed and personal details removed');
    } catch (err) {
      console.error('Close account failed:', err);
      toast.error('Could not delete this account');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-primary-bg px-4 md:px-8 py-6">
      <div className="max-w-[1100px] mx-auto">
        <Link to="/admin-dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-rich-black/60 hover:text-rich-black mb-4">
          <ChevronLeft size={14} /> Dashboard
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
          <h1 className="text-2xl font-black text-rich-black flex items-center gap-2">
            <Users size={22} className="text-accent-gold" /> Accounts
          </h1>
          <button
            onClick={load}
            disabled={!loaded}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-warm-gray text-rich-black disabled:opacity-50 flex items-center gap-1"
          >
            <RefreshCw size={13} className={loaded ? '' : 'animate-spin'} /> Refresh
          </button>
        </div>
        <p className="text-sm text-rich-black/60 mb-5">
          Every service provider and customer. Suspend someone to keep them out for now, or delete an account to remove their details.
        </p>

        <div className="flex gap-2 mb-4">
          {(['tasker', 'client'] as Kind[]).map((k) => {
            const n = users.filter((u) => (k === 'tasker' ? u.role === 'tasker' : u.role !== 'tasker') && accountState(u) !== 'closed').length;
            return (
              <button
                key={k}
                onClick={() => {
                  setKind(k);
                  setStateFilter('all');
                }}
                className={`px-5 py-2.5 rounded-xl text-sm font-bold border ${
                  kind === k ? 'bg-rich-black text-white border-rich-black' : 'bg-white text-rich-black border-warm-gray'
                }`}
              >
                {k === 'tasker' ? 'Service providers' : 'Customers'} ({n})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-5">
          {filters.map((f) => (
            <button
              key={f.id}
              onClick={() => setStateFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                stateFilter === f.id ? 'bg-accent-gold/15 text-rich-black border-accent-gold' : 'bg-white text-rich-black/70 border-warm-gray'
              }`}
            >
              {f.label} ({filterCounts[f.id]})
            </button>
          ))}
          <label className="ml-auto flex items-center gap-2 bg-white border border-warm-gray rounded-xl px-3 py-1.5 w-full sm:w-72">
            <Search size={14} className="text-rich-black/40 shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, email, phone or ID"
              className="w-full text-sm outline-none bg-transparent"
            />
          </label>
        </div>

        {!loaded ? (
          <p className="text-sm text-rich-black/50">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="text-sm text-rich-black/50">Nobody here.</p>
        ) : (
          <div className="space-y-3">
            {shown.map((u) => {
              const state = accountState(u);
              const badge = STATE_BADGE[state];
              const c = counts.get(u.uid);
              const busy = busyId === u.uid;
              const protectedAccount = isAdminAccount(u);
              return (
                <div key={u.uid} className="bg-white rounded-2xl border border-warm-gray p-4 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 basis-64">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-bold text-rich-black truncate">{u.displayName || 'No name'}</h2>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${badge.cls}`}>{badge.label}</span>
                        {u.docsVerifiedAt && (
                          <span className="px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide bg-emerald-600 text-white border-emerald-600">Verified</span>
                        )}
                        {protectedAccount && (
                          <span className="px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide bg-rich-black text-white border-rich-black">Admin</span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-rich-black/60">
                        {u.email && (
                          <a href={`mailto:${u.email}`} className="flex items-center gap-1 hover:text-rich-black min-w-0">
                            <Mail size={12} className="shrink-0" /> <span className="truncate">{u.email}</span>
                          </a>
                        )}
                        {u.phone && (
                          <a href={`tel:${u.phone}`} className="flex items-center gap-1 hover:text-rich-black">
                            <Phone size={12} /> {u.phone}
                          </a>
                        )}
                        {u.location && <span>{u.location}</span>}
                        <span>Joined {when(u.createdAt)}</span>
                      </div>
                      {u.role === 'tasker' && state !== 'closed' && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {(u.services || []).length > 0 ? (
                            (u.services || []).map((s) => (
                              <span key={s} className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">{s}</span>
                            ))
                          ) : (
                            <span className="text-rich-black/40">No approved categories yet</span>
                          )}
                          {c?.pending ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                              {c.pending} waiting for review
                            </span>
                          ) : null}
                        </div>
                      )}
                      {state === 'suspended' && (
                        <p className="mt-2 text-xs text-amber-700">
                          Suspended {when(u.suspendedAt)}{u.suspendedBy ? ` by ${u.suspendedBy}` : ''}{u.suspendReason ? ` – ${u.suspendReason}` : ''}
                        </p>
                      )}
                      {state === 'closed' && (
                        <p className="mt-2 text-xs text-rich-black/50">Closed {when(u.deletedAt)}{u.deletedBy ? ` by ${u.deletedBy}` : ''} · ID {u.uid}</p>
                      )}
                    </div>

                    {state !== 'closed' && !protectedAccount && (
                      <div className="flex flex-wrap gap-2 shrink-0 w-full md:w-auto">
                        {u.role === 'tasker' && (
                          <Link
                            to={`/admin-verifications?uid=${encodeURIComponent(u.uid)}${c?.pending ? '' : '&show=all'}`}
                            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1 ${
                              c?.pending ? 'bg-emerald-600 text-white' : 'bg-white border border-warm-gray text-rich-black'
                            }`}
                          >
                            <FileCheck2 size={14} /> {c?.pending ? 'Review & approve' : 'Documents'}
                          </Link>
                        )}
                        {state === 'active' ? (
                          <button
                            disabled={busy}
                            onClick={() => setPending({ action: 'suspend', user: u })}
                            className="px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-amber-300 text-amber-700 disabled:opacity-50 flex items-center gap-1"
                          >
                            <Ban size={14} /> Suspend
                          </button>
                        ) : (
                          <button
                            disabled={busy}
                            onClick={() => reactivate(u)}
                            className="px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-emerald-300 text-emerald-700 disabled:opacity-50 flex items-center gap-1"
                          >
                            <RotateCcw size={14} /> Reactivate
                          </button>
                        )}
                        <button
                          disabled={busy}
                          onClick={() => setPending({ action: 'delete', user: u })}
                          className="px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-red-300 text-red-600 disabled:opacity-50 flex items-center gap-1"
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="mt-8 text-[11px] text-rich-black/40 flex items-start gap-1.5">
          <ShieldCheck size={12} className="shrink-0 mt-0.5" />
          Deleting removes the person's details, public profile and documents, and keeps them out. Their sign-in itself stays in
          Firebase Authentication; remove it there (Authentication → Users) if they should be able to sign up again from scratch.
        </p>
      </div>

      {pending && (
        <ConfirmDialog
          pending={pending}
          onCancel={() => setPending(null)}
          onConfirm={(reason) => {
            const p = pending;
            setPending(null);
            if (p.action === 'suspend') suspend(p.user, reason);
            else closeAccount(p.user);
          }}
        />
      )}
    </div>
  );
}

function ConfirmDialog({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: NonNullable<Pending>;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { action, user } = pending;
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const name = user.displayName || 'this account';
  const isDelete = action === 'delete';
  const ready = isDelete ? typed.trim().toUpperCase() === 'DELETE' : true;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onCancel}>
      <div className="bg-white rounded-2xl w-full max-w-md p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <h3 className="font-black text-rich-black text-lg">{isDelete ? `Delete ${name}?` : `Suspend ${name}?`}</h3>
          <button onClick={onCancel} className="p-1 rounded-lg hover:bg-primary-bg" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        {isDelete ? (
          <>
            <ul className="text-sm text-rich-black/70 space-y-1.5 mb-4 list-disc pl-5">
              <li>Their name, email, phone and location are removed.</li>
              {user.role === 'tasker' && <li>Their public profile and verification documents are deleted.</li>}
              <li>Their open requests are cancelled. Past tasks stay for your records.</li>
              <li>They can't use the app with this sign-in again. This can't be undone.</li>
            </ul>
            {(user.walletBalance || 0) > 0 && (
              <p className="text-sm text-red-600 mb-3">Their wallet shows KES {user.walletBalance?.toLocaleString()}. Settle it before deleting.</p>
            )}
            <label className="text-xs font-semibold text-rich-black/70">Type DELETE to confirm</label>
            <input
              autoFocus
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="mt-1 w-full border border-warm-gray rounded-xl px-3 py-2 text-sm outline-none focus:border-rich-black"
            />
          </>
        ) : (
          <>
            <p className="text-sm text-rich-black/70 mb-3">
              They'll see a "suspended" screen when they open the app and can't post requests, take jobs or send messages until you reactivate
              them.{user.role === 'tasker' ? ' Clients stop seeing them as available.' : ''}
            </p>
            <label className="text-xs font-semibold text-rich-black/70">Reason (they'll see this)</label>
            <textarea
              autoFocus
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              className="mt-1 w-full border border-warm-gray rounded-xl px-3 py-2 text-sm outline-none focus:border-rich-black"
            />
          </>
        )}
        <div className="flex justify-end gap-2 mt-4">
          <button onClick={onCancel} className="px-4 py-2 rounded-xl text-sm font-semibold bg-white border border-warm-gray">
            Cancel
          </button>
          <button
            disabled={!ready}
            onClick={() => onConfirm(reason)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold text-white disabled:opacity-40 ${isDelete ? 'bg-red-600' : 'bg-amber-600'}`}
          >
            {isDelete ? 'Delete account' : 'Suspend'}
          </button>
        </div>
      </div>
    </div>
  );
}
