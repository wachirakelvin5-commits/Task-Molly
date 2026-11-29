// Firebase App Check: each browser gets a short-lived pass from an invisible reCAPTCHA check,
// and Firestore can then refuse requests without one (scripts posting to Random, for example).
// Enforcement is switched on in Firebase console → App Check, not here.
// Cost and limits: .claude/skills/ops-cost/references/limits.md ("reCAPTCHA and App Check").

import type { FirebaseApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check';

// reCAPTCHA (Fraud Defense) key "Task Molly web", project task-molly. Public by design: Google
// only accepts it on task-molly.com and task-molly-admin.pages.dev (and their subdomains).
export const RECAPTCHA_SITE_KEY: string =
  import.meta.env.VITE_RECAPTCHA_SITE_KEY || '6LddrTcuAAAAACntNc3sCPzTq4t6pYbOOw6IcvI_';

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/**
 * Starts App Check, or returns null where it can't work:
 * - outside a browser, or against the Firebase emulators;
 * - on localhost without a debug token (reCAPTCHA refuses localhost). To work locally once
 *   App Check is enforced, register a debug token in Firebase console → App Check → Manage
 *   debug tokens and put it in VITE_APPCHECK_DEBUG_TOKEN (never commit it).
 */
export function startAppCheck(app: FirebaseApp): AppCheck | null {
  if (typeof window === 'undefined') return null;
  if (import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') return null;

  if (LOCAL_HOSTS.includes(window.location.hostname)) {
    const debugToken = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN;
    if (!debugToken) return null;
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
  }

  try {
    return initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (error) {
    // Never stop the app from loading; until enforcement is on, requests still work without a pass.
    console.warn('App Check could not start:', error);
    return null;
  }
}
