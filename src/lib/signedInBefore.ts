const KEY = 'taskmolly_signed_in_before';

/** Notes that someone has signed in on this phone, so the landing page's buttons open on Sign In next time. */
export function rememberSignIn(): void {
  try { localStorage.setItem(KEY, '1'); } catch { /* storage unavailable: they just see Sign Up first */ }
}

export function signedInBefore(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
