import { useEffect, useRef } from 'react';
import { fillMissingPhone, needsPhoneCheck } from '../lib/savePhone';
import type { UserProfile } from '../types';

/**
 * Puts the person's number on their open jobs that don't carry it yet, such as jobs posted or
 * accepted before sign-up asked for one. Each job is checked once while the screen is open.
 */
export function usePhoneOnJobs(user: UserProfile, jobs: Record<string, any>[]) {
  const checked = useRef(new Set<string>());
  useEffect(() => {
    if (!user.phone) return;
    for (const job of jobs) {
      // A job is checked again when a provider takes it, as that is when the number is needed.
      const key = `${job.id}:${job.status}`;
      if (!needsPhoneCheck(user, job) || checked.current.has(key)) continue;
      checked.current.add(key);
      fillMissingPhone(user, job.id).catch((err) => console.warn('Could not add the number to a job:', err));
    }
  }, [user.uid, user.phone, user.role, jobs]);
}
