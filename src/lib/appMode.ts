// Is task-molly running as the installed app (added to the home screen) or in a browser tab?
// Installed app: opens on the dashboard, or on sign in / sign up. It never shows the landing page.
// Website in a browser: the main address always shows the first landing page.

type MatchMedia = (query: string) => { matches: boolean };

export function isInstalledApp(
  win: { matchMedia?: MatchMedia; navigator?: { standalone?: boolean } } | undefined =
    typeof window !== 'undefined' ? (window as any) : undefined,
): boolean {
  if (!win) return false;
  // iPhone / iPad "Add to Home Screen"
  if (win.navigator?.standalone === true) return true;
  // Android, desktop Chrome / Edge installed app (manifest display: standalone)
  try {
    return ['standalone', 'fullscreen', 'minimal-ui'].some(
      (mode) => !!win.matchMedia?.(`(display-mode: ${mode})`).matches,
    );
  } catch {
    return false;
  }
}

/** Where "/" leads: null is the landing page (website only); the app goes to the dashboard, or to sign in. */
export function homeRouteFor(user: { role?: string } | null, installed: boolean): string | null {
  if (!installed) return null;
  if (!user) return '/auth';
  return user.role === 'tasker' ? '/provider-dashboard' : '/dashboard';
}
