import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BadgeCheck, ChevronLeft, CheckCircle2, XCircle, FileText, Lock, LockOpen, ShieldCheck } from 'lucide-react';
import { activeServiceIds } from '../lib/serviceMatch';
import { arrayRemove, arrayUnion, collection, doc, getDoc, onSnapshot, serverTimestamp, writeBatch, deleteField } from 'firebase/firestore';
import { toast } from 'sonner';
import { auth, db } from '../firebase';
import { ServiceVerification, ServiceVerificationDoc } from '../types';
import { VERIFICATIONS, categoryForService } from '../lib/verificationService';
import { PROVIDER_PROFILES } from '../lib/providerProfile';
import { isBlockedAccount } from '../lib/accountStatus';
import {
  PROVIDER_CHECKS, needsLocking, removeVerified, unlockDocuments, unlockOlderDocuments, type Documents, type ProviderCheckRecord,
} from '../lib/providerCheck';
import type { OpenLock } from '../lib/documentLock';
import MarkVerifiedDialog from '../components/MarkVerifiedDialog';

/**
 * Admin review of provider verification documents (admin site only).
 * Approving is the only way a provider gains a service category, which is what lets them
 * accept jobs in it (firestore.rules → providerTransition).
 *
 * "Mark as verified" is a second, separate step per provider: it records what was checked and
 * locks their documents behind the admins' passphrase (src/lib/providerCheck.ts).
 */

type Row = ServiceVerification & { id: string; uid: string; providerName?: string; locked?: any };
type Filter = 'pending' | 'verified' | 'rejected' | 'all';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'pending', label: 'Waiting for review' },
  { id: 'verified', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
];

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString() : '');

function DocPreview({ label, file }: { label: string; file?: ServiceVerificationDoc | null }) {
  if (!file?.dataUrl) {
    return (
      <div className="rounded-xl border border-dashed border-warm-gray p-3 text-xs text-rich-black/40">
        {label}: not provided
      </div>
    );
  }
  const isImage = file.dataUrl.startsWith('data:image/') || /^https?:\/\//.test(file.dataUrl);
  return (
    <div className="rounded-xl border border-warm-gray p-2 min-w-0">
      <p className="text-[10px] font-bold uppercase tracking-widest text-rich-black/50 mb-1">{label}</p>
      {isImage ? (
        <a href={file.dataUrl} target="_blank" rel="noreferrer">
          <img src={file.dataUrl} alt={label} className="w-full h-40 object-contain bg-primary-bg rounded-lg" />
        </a>
      ) : (
        <a
          href={file.dataUrl}
          download={file.name || `${label}.pdf`}
          className="flex items-center gap-2 text-xs font-semibold text-rich-black underline"
        >
          <FileText size={14} /> Download {file.name || 'file'}
        </a>
      )}
    </div>
  );
}

export default function AdminVerifications() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  // Opened from Accounts for one provider: ?uid=<their id>, and &show=all for every status.
  const [params, setParams] = useSearchParams();
  const onlyUid = params.get('uid');
  const [filter, setFilter] = useState<Filter>(params.get('show') === 'all' ? 'all' : 'pending');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [checks, setChecks] = useState<Record<string, ProviderCheckRecord>>({});
  // The key and anything opened with it live only on this page: leaving it locks them again.
  const [lock, setLock] = useState<OpenLock | null>(null);
  const [opened, setOpened] = useState<Record<string, Documents>>({});
  const [older, setOlder] = useState<Record<string, ServiceVerification[]>>({});
  const [dialog, setDialog] = useState<{ mode: 'verify' | 'lock' | 'unlock'; row: Row } | null>(null);

  useEffect(
    () =>
      onSnapshot(
        collection(db, PROVIDER_CHECKS),
        (snap) => setChecks(Object.fromEntries(snap.docs.map((d) => [d.id, d.data() as ProviderCheckRecord]))),
        (err) => console.warn('Could not load verified marks (are the latest database rules published?):', err),
      ),
    [],
  );

  const openDocuments = async (row: Row, key: OpenLock) => {
    try {
      const [docs, old] = await Promise.all([unlockDocuments(key, row.id, row.locked), unlockOlderDocuments(key, row.uid)]);
      setOpened((o) => ({ ...o, [row.id]: docs }));
      if (old) setOlder((o) => ({ ...o, [row.uid]: Object.values(old) }));
    } catch (err) {
      console.error('Could not open documents:', err);
      toast.error('Could not open these documents');
    }
  };

  const unmark = async (row: Row) => {
    if (!window.confirm(`Remove the Verified mark from ${row.providerName || 'this provider'}? Their approved services and locked documents stay as they are.`)) return;
    setBusyId(row.id);
    try {
      await removeVerified(row.uid, reviewer());
      toast.success('Verified mark removed');
    } catch (err) {
      console.error('Could not remove the mark:', err);
      toast.error('Could not remove the mark');
    } finally {
      setBusyId(null);
    }
  };

  useEffect(
    () =>
      onSnapshot(
        collection(db, VERIFICATIONS),
        (snap) => {
          setRows(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
          setLoaded(true);
        },
        (err) => {
          console.error('Could not load verifications:', err);
          toast.error('Could not load verifications');
          setLoaded(true);
        },
      ),
    [],
  );

  const shown = useMemo(
    () =>
      rows
        .filter((r) => !onlyUid || r.uid === onlyUid)
        .filter((r) => filter === 'all' || r.status === filter)
        .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || '')),
    [rows, filter, onlyUid],
  );
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { pending: 0, verified: 0, rejected: 0, all: 0 };
    rows.forEach((r) => {
      if (onlyUid && r.uid !== onlyUid) return;
      c.all++;
      if (r.status in c) c[r.status as Filter]++;
    });
    return c;
  }, [rows, onlyUid]);

  const reviewer = () => auth.currentUser?.email || 'admin';

  // Every service this provider has active once `row` gets its new status (src/lib/serviceMatch.ts).
  const activeAfter = (row: Row, status: Row['status'], user: any, granted: string[]) => activeServiceIds({
    ...(user?.serviceVerifications || {}),
    ...Object.fromEntries(rows.filter((r) => r.uid === row.uid).map((r) => [r.serviceId, r])),
    [row.serviceId]: { status },
  }, granted);

  const approve = async (row: Row) => {
    const category = categoryForService(row.serviceId);
    if (!category) {
      toast.error(`"${row.serviceName}" is not in the service catalog, so it has no category to grant.`);
      return;
    }
    setBusyId(row.id);
    try {
      const user = (await getDoc(doc(db, 'users', row.uid))).data();
      if (!user) throw new Error('Provider account not found');
      const batch = writeBatch(db);
      batch.update(doc(db, VERIFICATIONS, row.id), {
        status: 'verified',
        reviewedAt: new Date().toISOString(),
        reviewedBy: reviewer(),
        rejectionReason: deleteField(),
      });
      batch.update(doc(db, 'users', row.uid), {
        services: arrayUnion(category),
        activeServices: activeAfter(row, 'verified', user, [...(user.services || []), category]),
      });
      // A suspended provider stays hidden from clients until reactivated (Accounts page).
      if (!isBlockedAccount(user)) {
        batch.set(
          doc(db, PROVIDER_PROFILES, row.uid),
          {
            uid: row.uid,
            name: String(user.displayName || 'Provider').slice(0, 100),
            services: arrayUnion(category),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      }
      await batch.commit();
      toast.success(`Approved. ${row.providerName || 'The provider'} can now take ${row.serviceName || category} jobs.`);
    } catch (err) {
      console.error('Approve failed:', err);
      toast.error('Could not approve this verification');
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (row: Row) => {
    const reason = window.prompt('Reason for rejecting (the provider will see this):', row.rejectionReason || '');
    if (reason === null) return;
    setBusyId(row.id);
    try {
      const category = categoryForService(row.serviceId);
      // Take the category away unless another approved service of theirs is in it.
      const stillCovered = rows.some(
        (r) => r.uid === row.uid && r.id !== row.id && r.status === 'verified' && categoryForService(r.serviceId) === category,
      );
      const user = (await getDoc(doc(db, 'users', row.uid))).data();
      const batch = writeBatch(db);
      batch.update(doc(db, VERIFICATIONS, row.id), {
        status: 'rejected',
        rejectionReason: reason.trim().slice(0, 500) || 'Documents could not be verified',
        reviewedAt: new Date().toISOString(),
        reviewedBy: reviewer(),
      });
      const dropsCategory = !!category && !stillCovered;
      if (user) {
        batch.update(doc(db, 'users', row.uid), {
          activeServices: activeAfter(row, 'rejected', user, user.services || []),
          ...(dropsCategory ? { services: arrayRemove(category) } : {}),
        });
      }
      if (dropsCategory) {
        batch.set(
          doc(db, PROVIDER_PROFILES, row.uid),
          { uid: row.uid, services: arrayRemove(category), updatedAt: serverTimestamp() },
          { merge: true },
        );
      }
      await batch.commit();
      toast.success('Rejected');
    } catch (err) {
      console.error('Reject failed:', err);
      toast.error('Could not reject this verification');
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
        <h1 className="text-2xl font-black text-rich-black flex items-center gap-2 mb-1">
          <ShieldCheck size={22} className="text-accent-gold" /> Provider verifications
        </h1>
        <p className="text-sm text-rich-black/60 mb-5">
          Providers only see and take jobs for a service after you approve their documents here.
        </p>

        {onlyUid && (
          <div className="flex flex-wrap items-center gap-2 mb-3 text-xs text-rich-black/70">
            <span className="px-3 py-1.5 rounded-lg bg-accent-gold/15 border border-accent-gold font-semibold">
              One provider: {rows.find((r) => r.uid === onlyUid)?.providerName || onlyUid}
            </span>
            <button onClick={() => setParams({})} className="underline font-semibold">Show every provider</button>
            <Link to="/admin-accounts" className="underline font-semibold">Back to Accounts</Link>
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-5">
          {FILTERS.filter((f) => f.id !== 'all' || onlyUid).map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                filter === f.id ? 'bg-rich-black text-white border-rich-black' : 'bg-white text-rich-black border-warm-gray'
              }`}
            >
              {f.label} ({counts[f.id]})
            </button>
          ))}
        </div>

        {!loaded ? (
          <p className="text-sm text-rich-black/50">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="text-sm text-rich-black/50">Nothing here.</p>
        ) : (
          <div className="space-y-4">
            {shown.map((row) => {
              const busy = busyId === row.id;
              const check = checks[row.uid]?.removedAt ? undefined : checks[row.uid];
              const files: Documents = row.locked ? opened[row.id] || { selfie: null, idDocument: null, credential: null } : row;
              const hidden = !!row.locked && !opened[row.id];
              return (
                <div key={row.id} className="bg-white rounded-2xl border border-warm-gray p-4 md:p-5 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <h2 className="font-bold text-rich-black truncate">
                        {row.serviceName} <span className="text-rich-black/40 font-normal">· {categoryForService(row.serviceId) || 'no category'}</span>
                      </h2>
                      <p className="text-xs text-rich-black/60 truncate">
                        {row.providerName || 'Provider'} · ID {row.uid} · submitted {when(row.submittedAt)}
                      </p>
                      {row.status !== 'pending' && (
                        <p className="text-xs text-rich-black/50 mt-1">
                          {row.status === 'verified' ? 'Approved' : 'Rejected'} {when(row.reviewedAt)}
                          {(row as any).reviewedBy ? ` by ${(row as any).reviewedBy}` : ''}
                          {row.rejectionReason ? ` – ${row.rejectionReason}` : ''}
                        </p>
                      )}
                      {check && (
                        <p className="text-xs text-emerald-700 mt-1">
                          <BadgeCheck size={13} className="inline -mt-0.5 mr-1" />
                          <b>Verified</b> {when(check.at)} by {check.by} · ref {check.reference} · fee {check.fee === 'paid' ? `paid (${check.feeCode})` : 'not paid'}{' '}
                          <button disabled={busy} onClick={() => unmark(row)} className="underline text-rich-black/60 ml-1">Remove mark</button>
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {row.status === 'verified' && (!check || needsLocking(row)) && (
                        <button
                          disabled={busy}
                          onClick={() => setDialog({ mode: check ? 'lock' : 'verify', row })}
                          className="px-3 py-2 rounded-xl text-xs font-semibold bg-rich-black text-white disabled:opacity-50 flex items-center gap-1"
                        >
                          {check ? <Lock size={14} /> : <BadgeCheck size={14} />} {check ? 'Lock documents' : 'Mark as verified'}
                        </button>
                      )}
                      {row.status !== 'verified' && (
                        <button
                          disabled={busy}
                          onClick={() => approve(row)}
                          className="px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white disabled:opacity-50 flex items-center gap-1"
                        >
                          <CheckCircle2 size={14} /> Approve
                        </button>
                      )}
                      {row.status !== 'rejected' && (
                        <button
                          disabled={busy}
                          onClick={() => reject(row)}
                          className="px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-red-300 text-red-600 disabled:opacity-50 flex items-center gap-1"
                        >
                          <XCircle size={14} /> {row.status === 'verified' ? 'Revoke' : 'Reject'}
                        </button>
                      )}
                    </div>
                  </div>

                  {hidden ? (
                    <div className="rounded-xl border border-dashed border-warm-gray p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rich-black/60">
                      <span className="flex items-center gap-1.5"><Lock size={13} /> Documents locked {when(row.lockedAt)}</span>
                      <button
                        onClick={() => (lock ? void openDocuments(row, lock) : setDialog({ mode: 'unlock', row }))}
                        className="underline font-semibold text-rich-black flex items-center gap-1"
                      >
                        <LockOpen size={13} /> Open documents
                      </button>
                    </div>
                  ) : (
                  <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                    <DocPreview label="Selfie" file={files.selfie} />
                    <DocPreview label="ID document" file={files.idDocument} />
                    <DocPreview label="Permit / certificate" file={files.credential} />
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-rich-black/70">
                    <div><dt className="inline font-semibold">ID: </dt><dd className="inline">{files.idDocument?.idType?.replace('_', ' ') || '—'} {files.idDocument?.idNumber || ''}</dd></div>
                    <div><dt className="inline font-semibold">Credential: </dt><dd className="inline">{files.credential?.credentialType === 'taskmolly_training' ? 'taskmolly concierge training' : files.credential?.credentialType?.replace('_', ' ') || '—'} {files.credential?.documentNumber || ''}</dd></div>
                    {files.credential?.issuingAuthority && (
                      <div><dt className="inline font-semibold">Issued by: </dt><dd className="inline">{files.credential.issuingAuthority}</dd></div>
                    )}
                  </dl>
                  {row.locked && (
                    <>
                      {(older[row.uid] || []).map((v) => (
                        <div key={v.serviceId} className="mt-3">
                          <p className="text-xs font-semibold text-rich-black/70 mb-1">Older copy: {v.serviceName || v.serviceId}</p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <DocPreview label="Selfie" file={v.selfie} />
                            <DocPreview label="ID document" file={v.idDocument} />
                            <DocPreview label="Permit / certificate" file={v.credential} />
                          </div>
                        </div>
                      ))}
                      <button
                        onClick={() => setOpened(({ [row.id]: _, ...rest }) => rest)}
                        className="mt-2 text-xs underline font-semibold text-rich-black"
                      >
                        Hide documents
                      </button>
                    </>
                  )}
                  </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
      {dialog && (
        <MarkVerifiedDialog
          mode={dialog.mode}
          uid={dialog.row.uid}
          name={dialog.row.providerName || 'this provider'}
          admin={reviewer()}
          lock={lock}
          onLock={(key) => {
            setLock(key);
            if (dialog.mode === 'unlock') void openDocuments(dialog.row, key);
          }}
          onDone={() => setDialog(null)}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
