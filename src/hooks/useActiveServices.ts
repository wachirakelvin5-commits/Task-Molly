import { useEffect, useState } from 'react';
import { getProviderVerifications } from '../lib/verificationService';
import { ServiceVerification } from '../types';

// Each verification holds the provider's uploaded documents, so it is a big download just to learn
// which services are approved. Remember the answer and ask again once a day, when the provider's
// categories change, or when My Services has loaded them anyway.
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const cacheKey = (uid: string) => `provider_active_services_${uid}`;

interface Cached {
  ids: string[];
  categories: string;
  at: number;
}

function readCache(uid: string): Cached | null {
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey(uid)) || 'null');
    return Array.isArray(cached?.ids) ? cached : null;
  } catch {
    return null;
  }
}

/** Saves which services are approved, from verifications that were just loaded. */
export function rememberActiveServices(uid: string, categories: string[], verifications: Record<string, ServiceVerification>): string[] {
  const ids = Object.keys(verifications).filter((id) => verifications[id].status === 'verified').sort();
  // Approved categories but no approved services usually means the load failed: try again next time.
  if (ids.length > 0 || categories.length === 0) {
    try {
      localStorage.setItem(cacheKey(uid), JSON.stringify({ ids, categories: categories.join('|'), at: Date.now() } satisfies Cached));
    } catch {
      /* storage unavailable: it is loaded again next time */
    }
  }
  return ids;
}

/** The ids of the services this provider is approved for. */
export function useActiveServices(uid: string, categories: string[]): string[] {
  const [ids, setIds] = useState<string[]>(() => readCache(uid)?.ids || []);
  const key = categories.join('|');

  useEffect(() => {
    if (!uid) return;
    const cached = readCache(uid);
    if (cached && cached.categories === key && Date.now() - cached.at < MAX_AGE_MS) {
      setIds(cached.ids);
      return;
    }
    let stale = false;
    getProviderVerifications(uid).then((verifications) => {
      if (!stale) setIds(rememberActiveServices(uid, categories, verifications));
    });
    return () => { stale = true; };
  }, [uid, key]);

  return ids;
}
