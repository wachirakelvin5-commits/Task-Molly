// Is task-molly running as the installed app (added to the home screen) or in a browser tab?
// Installed app: signed-in people open straight to their dashboard.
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

/** Where "/" leads: the landing page on the website; the dashboard in the installed app when signed in. */
export function homeRouteFor(user: { role?: string } | null, installed: boolean): string | null {
  if (!user || !installed) return null; // show the landing page
  return user.role === 'tasker' ? '/provider-dashboard' : '/dashboard';
}
