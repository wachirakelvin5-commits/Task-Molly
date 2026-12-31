import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronLeft, ListChecks, RefreshCw } from 'lucide-react';
import { Timestamp, collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { VERIFICATIONS } from '../lib/verificationService';
import { accountState, matchesSearch } from '../lib/accountStatus';
import { categoryCoverage, checkProvider, type CheckedRequest, type CheckedService } from '../lib/taskCheck';

/**
 * Admin site → Task checker: whether each provider is getting the open tasks they should.
 * It only reads. The rule for who sees what is the one the provider's own page uses.
 *
 * Reads: provider records, verification records and the last day's requests, once when the page
 * opens and on Refresh. No live listener, to stay inside the Spark plan's daily reads.
 */

const MAX_ROWS = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

const STANDING: Record<string, { label: string; cls: string }> = {
  active: { label: 'getting tasks', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  review: { label: 'waiting for review', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  resend: { label: 'no tasks reach them', cls: 'bg-red-50 text-red-700 border-red-200' },
};

const howToFix = (s: CheckedService) => {
  if (!s.category) return 'This service has no category, so it can’t bring in tasks. They can apply for the closest service instead.';
  return s.old
    ? 'This is an old approval from before you reviewed documents. Ask them to open My Services and tap “Send again”, then approve it.'
    : 'You approved it, but the category wasn’t saved. On Provider verifications, tap Revoke (type any short reason), then Approve.';
};

interface Loaded {
  users: any[];
  verifications: any[];
  requests: CheckedRequest[];
  at: number;
  /** A list hit the limit, so some results may be missing. */
  partial: boolean;
}

export default function AdminTaskCheck() {
  const [data, setData] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<'problems' | 'review' | 'all'>('all');
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const at = Date.now();
      const [u, v, r] = await Promise.all([
        getDocs(query(collection(db, 'users'), where('role', '==', 'tasker'), limit(MAX_ROWS))),
        getDocs(query(collection(db, VERIFICATIONS), limit(MAX_ROWS))),
        getDocs(query(collection(db, 'serviceRequests'), where('postedAt', '>=', Timestamp.fromMillis(at - DAY_MS)), orderBy('postedAt', 'desc'), limit(MAX_ROWS))),
      ]);
      setData({
        users: u.docs.map((d) => ({ ...d.data(), uid: d.id })),
        // Keep only what the check needs, not the photos and ID documents.
        verifications: v.docs.map((d) => {
          const { uid, serviceId, serviceName, status } = d.data();
          return { uid, serviceId, serviceName, status };
        }),
        requests: r.docs.map((d) => ({ ...(d.data() as CheckedRequest), id: d.id })),
        at,
        partial: [u, v, r].some((s) => s.size === MAX_ROWS),
      });
    } catch (err) {
      console.error('Could not run the task check:', err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(
    () =>
      (data?.users || [])
        .filter((u) => accountState(u) !== 'closed')
        .map((user) => ({ user, check: checkProvider(user, data!.verifications.filter((v) => v.uid === user.uid), data!.requests, data!.at) }))
        .sort((a, b) => b.check.problems.length - a.check.problems.length || a.check.name.localeCompare(b.check.name)),
    [data],
  );
  const coverage = useMemo(() => (data ? categoryCoverage(rows.map((r) => r.check), data.requests, data.at) : []), [rows, data]);

  const isWaiting = (r: (typeof rows)[number]) => r.check.services.some((s) => s.standing === 'review');
  const views = [
    { id: 'all' as const, label: 'All pros', rows },
    { id: 'problems' as const, label: 'Missing tasks', rows: rows.filter((r) => r.check.problems.length > 0) },
    { id: 'review' as const, label: 'Waiting for review', rows: rows.filter(isWaiting) },
  ];
  const shown = views.find((v) => v.id === view)!.rows.filter((r) => matchesSearch(r.user, search));

  return (
    <div className="min-h-[100dvh] bg-primary-bg px-4 md:px-8 py-6">
      <div className="max-w-[1100px] mx-auto">
        <Link to="/admin-dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-rich-black/60 hover:text-rich-black mb-4">
          <ChevronLeft size={14} /> Dashboard
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
          <h1 className="text-2xl font-black text-rich-black flex items-center gap-2">
            <ListChecks size={22} className="text-accent-gold" /> Task checker
          </h1>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-warm-gray text-rich-black disabled:opacity-50 flex items-center gap-1"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Check again
          </button>
        </div>
        <p className="text-sm text-rich-black/60 mb-5">
          Is every pro seeing the open tasks for the services you approved?
          {data && <> Checked at {new Date(data.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.</>}
        </p>

        {failed && (
          <p role="alert" className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            The check couldn’t load. {data ? 'You’re seeing the last results.' : 'Check your connection and try again.'}
          </p>
        )}
        {data?.partial && (
          <p className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
            There are more than {MAX_ROWS} records, so this check doesn’t cover everything and some results may be wrong.
          </p>
        )}

        {!data ? (
          loading && <p className="text-sm text-rich-black/50">Checking…</p>
        ) : (
          <>
            <h2 className="text-sm font-bold text-rich-black mb-2">Open tasks by category</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-6">
              {coverage.map((c) => {
                const uncovered = c.unseen > 0;
                return (
                  <div key={c.category} className={`rounded-xl border p-3 min-w-0 ${uncovered ? 'bg-red-50 border-red-200' : 'bg-white border-warm-gray'}`}>
                    <p className="text-xs font-bold text-rich-black">{c.category}</p>
                    <p className={`text-xs mt-1 ${uncovered ? 'text-red-700 font-semibold' : 'text-rich-black/60'}`}>
                      {plural(c.open, 'open task')} · {c.providers === 0 ? 'no pros' : plural(c.providers, 'pro')}
                      {c.unseen > 0 && c.providers > 0 && <> · {plural(c.unseen, 'task')} no pro offers</>}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 mb-4">
              {views.map((v) => (
                <button
                  key={v.id}
                  onClick={() => setView(v.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    view === v.id ? 'bg-accent-gold/15 text-rich-black border-accent-gold' : 'bg-white text-rich-black/70 border-warm-gray'
                  }`}
                >
                  {v.label} ({v.rows.length})
                </button>
              ))}
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, email, phone or ID"
                aria-label="Find a pro"
                className="sm:ml-auto bg-white border border-warm-gray rounded-xl px-3 py-1.5 w-full sm:w-72 text-sm outline-none focus:border-accent-gold"
              />
            </div>

            {shown.length === 0 && (
              <p className="text-sm text-rich-black/50">
                {search ? 'Nobody matches that search.' : view === 'problems' ? 'No pro is missing tasks for an approved service.' : 'Nobody here.'}
              </p>
            )}
            <div className="space-y-3">
              {shown.map(({ check: c }) => (
                <div key={c.uid} data-testid="pro" className={`bg-white rounded-2xl border p-4 min-w-0 ${c.problems.length ? 'border-red-300' : 'border-warm-gray'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <h3 className="font-bold text-rich-black min-w-0 break-words">
                      {c.name}
                      {c.blocked && <span className="ml-2 px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase bg-amber-50 text-amber-700 border-amber-200">Suspended</span>}
                    </h3>
                    <p className="text-sm font-black text-rich-black">Should see {plural(c.visible, 'task')} now</p>
                  </div>

                  <p className="text-xs text-rich-black/60 mt-1">
                    {c.blocked ? 'Suspended, so they can’t take tasks until you reactivate them.' : c.active.length ? <>Gets tasks for: <b className="text-rich-black">{c.services.filter((s) => s.standing === 'active').map((s) => s.name).join(', ')}</b></> : 'No approved services, so no tasks reach them.'}
                  </p>
                  {!c.blocked && (c.leftOut.expired > 0 || c.leftOut.turnedDown > 0 || c.leftOut.own > 0) && (
                    <p className="text-xs text-rich-black/60 mt-1">
                      Left out in the last 24 hours:{' '}
                      {[
                        c.leftOut.expired && `${c.leftOut.expired} over 3 hours old`,
                        c.leftOut.turnedDown && `${c.leftOut.turnedDown} where the client turned them down`,
                        c.leftOut.own && `${c.leftOut.own} they posted themselves`,
                      ].filter(Boolean).join(', ')}
                    </p>
                  )}

                  {c.services.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                      {c.services.map((s) => (
                        <span key={s.id} className={`px-2 py-0.5 rounded-full border font-semibold ${STANDING[s.standing].cls}`}>
                          {s.name}: {STANDING[s.standing].label}
                        </span>
                      ))}
                    </div>
                  )}

                  {c.problems.map((s) => (
                    <p key={s.id} className="mt-2 text-xs text-red-700 flex items-start gap-1.5">
                      <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                      <span><b>{s.name}{s.category ? ` (${s.category})` : ''}:</b> {howToFix(s)}</span>
                    </p>
                  ))}

                  {c.services.some((s) => !s.old) && (
                    <Link to={`/admin-verifications?uid=${encodeURIComponent(c.uid)}&show=all`} className="inline-block mt-2 text-xs font-semibold underline text-rich-black/70 hover:text-rich-black">
                      Open their verifications
                    </Link>
                  )}
                </div>
              ))}
            </div>
            <p className="mt-5 text-xs text-rich-black/50">
              Not counted: tasks a pro hid with “Not for me”. Those are saved only on their own phone.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
