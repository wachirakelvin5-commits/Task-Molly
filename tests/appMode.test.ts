import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isInstalledApp, homeRouteFor } from '../src/lib/appMode';

const win = (modes: string[], standalone?: boolean) => ({
  matchMedia: (q: string) => ({ matches: modes.some((m) => q.includes(m)) }),
  navigator: { standalone },
});

test('detects the installed app, not a browser tab', () => {
  assert.equal(isInstalledApp(win([])), false);
  assert.equal(isInstalledApp(win(['standalone'])), true);
  assert.equal(isInstalledApp(win([], true)), true); // iPhone home screen
  assert.equal(isInstalledApp(undefined), false);
});

test('website always shows the landing page; the app opens the dashboard, or sign in, and never the landing page', () => {
  assert.equal(homeRouteFor(null, false), null);
  assert.equal(homeRouteFor(null, true), '/auth');
  assert.equal(homeRouteFor({ role: 'client' }, false), null);
  assert.equal(homeRouteFor({ role: 'client' }, true), '/dashboard');
  assert.equal(homeRouteFor({ role: 'tasker' }, true), '/provider-dashboard');
});
