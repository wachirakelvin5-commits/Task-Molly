import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { toast } from 'sonner';
import { db } from '../firebase';
import { syncProviderProfile } from '../lib/providerProfile';
import { ACTIVE_STATUSES, HISTORY_STATUSES } from '../lib/providerJobs';
import { ServiceCategory, isRequestExpired, normalizeProviderCategories, toDate } from '../lib/serviceRequests';
import { signOutUser } from '../lib/signOutUser';
import { UserProfile } from '../types';

const byNewest = (a: any, b: any) =>
  (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0);

const onlineKey = (uid: string) => `provider_online_${uid}`;

function rememberOnline(uid: string, online: boolean) {
  try {
    localStorage.setItem(onlineKey(uid), String(online));
  } catch {
    /* storage unavailable: the profile still remembers it */
  }
}

async function saveOnline(uid: string, online: boolean) {
  await updateDoc(doc(db, 'users', uid), { isOnline: online });
  await syncProviderProfile(uid);
}

/**
 * A provider's open requests, jobs and Online switch, kept live.
 * Used once, by ProviderLayout, so every provider page shares the same database listeners.
 */
export function useProviderJobs(user: UserProfile) {
  const [categories, setCategories] = useState<ServiceCategory[]>(() => normalizeProviderCategories(user.services));
  const [openRequests, setOpenRequests] = useState<any[]>([]);
  const [myJobs, setMyJobs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [hiddenIds, setHiddenIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(`ignored_tasks_${user.uid}`) || '[]');
    } catch {
      return [];
    }
  });
  const [online, setOnlineState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(onlineKey(user.uid));
      if (saved !== null) return saved === 'true';
    } catch {
      /* storage unavailable: use the profile */
    }
    return user.isOnline ?? true;
  });

  // Requests expire, so look at the clock every minute.
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(interval);
  }, []);

  // Signing out marks the profile offline. Put back what the switch says when they return.
  useEffect(() => {
    if (user.uid && user.isOnline !== online) {
      saveOnline(user.uid, online).catch((err) => console.warn('Could not save online status:', err));
    }
  }, [user.uid]);

  // Follow the saved profile (the user prop can be stale after edits, or after an admin
  // approves a verification). Categories are granted by an admin, so only read them here.
  useEffect(() => {
    if (!user.uid) return;
    return onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      setCategories(normalizeProviderCategories(snapshot.data()?.services || []));
    }, (err) => console.warn('Could not load provider profile:', err));
  }, [user.uid]);

  // Open requests in this provider's categories.
  useEffect(() => {
    if (!user.uid || categories.length === 0) {
      setOpenRequests([]);
      return;
    }
    const q = query(
      collection(db, 'serviceRequests'),
      where('status', '==', 'pending'),
      where('serviceCategory', 'in', categories)
    );
    return onSnapshot(q, (snapshot) => {
      setOpenRequests(snapshot.docs.map(d => ({ id: d.id, ...d.data() })).sort(byNewest));
    }, (err) => {
      console.warn('Could not list open requests:', err);
    });
  }, [user.uid, categories.join('|')]);

  // Everything this provider has accepted, is working on, or has finished.
  useEffect(() => {
    if (!user.uid) {
      setLoading(false);
      return;
    }
    const q = query(
      collection(db, 'serviceRequests'),
      where('providerId', '==', user.uid),
      where('status', 'in', [...ACTIVE_STATUSES, ...HISTORY_STATUSES])
    );
    return onSnapshot(q, (snapshot) => {
      setMyJobs(snapshot.docs.map(d => ({ id: d.id, ...d.data() })).sort(byNewest));
      setLoading(false);
    }, (err) => {
      console.warn('Could not list your jobs:', err);
      setLoading(false);
    });
  }, [user.uid]);

  const matching = openRequests.filter(r =>
    r.clientId !== user.uid &&
    !hiddenIds.includes(r.id) &&
    !(r.rejectedProviderIds || []).includes(user.uid) &&
    !isRequestExpired(r, now)
  );

  const setOnline = async (next: boolean) => {
    setOnlineState(next);
    rememberOnline(user.uid, next);
    if (next) toast.success("You're online. New requests will show up here.");
    else toast.info("You're offline. New requests are hidden, and the jobs you've accepted stay in My Jobs.");
    try {
      await saveOnline(user.uid, next);
    } catch (err) {
      console.warn('Could not save online status:', err);
    }
  };

  const hideRequest = (requestId: string) => {
    const updated = [...hiddenIds, requestId];
    setHiddenIds(updated);
    try {
      localStorage.setItem(`ignored_tasks_${user.uid}`, JSON.stringify(updated));
    } catch {
      /* storage unavailable: hidden until the page reloads */
    }
  };

  /** Runs a job action with its message. Resolves to whether it worked. */
  const runAction = async (requestId: string, action: () => Promise<void>, successMessage: string): Promise<boolean> => {
    setBusyId(requestId);
    try {
      await action();
      toast.success(successMessage);
      return true;
    } catch (err) {
      console.error('Job action failed:', err);
      toast.error('That action is no longer available – the request may have been taken, cancelled or expired.');
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const logOut = async () => {
    // Keep the switch as it is for next time, but show clients this provider has gone.
    rememberOnline(user.uid, online);
    // Don't let a slow connection keep them signed in.
    await Promise.race([
      saveOnline(user.uid, false).catch((err) => console.warn('Could not save online status:', err)),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);
    await signOutUser();
  };

  return {
    categories,
    loading,
    online,
    setOnline,
    /** Requests this provider can take now. Empty while offline. */
    newRequests: online ? matching : [],
    /** How many requests are out of sight because the provider is offline. */
    waitingCount: online ? 0 : matching.length,
    activeJobs: myJobs.filter(j => ACTIVE_STATUSES.includes(j.status)),
    historyJobs: myJobs.filter(j => HISTORY_STATUSES.includes(j.status)),
    busyId,
    runAction,
    hideRequest,
    logOut,
  };
}
