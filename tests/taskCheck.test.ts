import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryCoverage, checkProvider } from '../src/lib/taskCheck';

const now = Date.parse('2026-12-29T12:00:00Z');
const hoursAgo = (h: number) => new Date(now - h * 3600_000);
const task = (id: string, serviceCategory: string, extra = {}) => ({ id, status: 'pending', serviceCategory, clientId: 'alice', postedAt: hoursAgo(1), ...extra });
const v = (serviceId: string, status: 'pending' | 'verified' | 'rejected') => ({ serviceId, serviceName: serviceId, status });

const requests = [
  task('a', 'Plumbing & Water'),
  task('b', 'Plumbing & Water', { postedAt: hoursAgo(4) }),
  task('c', 'Plumbing & Water', { rejectedProviderIds: ['bob'] }),
  task('d', 'Plumbing & Water', { clientId: 'bob' }),
  task('e', 'Cleaning & Domestic'),
  task('f', 'Plumbing & Water', { status: 'accepted' }),
];

test('counts the open tasks a pro should see, and why the others are left out', () => {
  const c = checkProvider({ uid: 'bob', services: ['Plumbing & Water'] }, [v('plumbing_repairs', 'verified')], requests, now);
  assert.equal(c.visible, 1);
  assert.deepEqual(c.leftOut, { expired: 1, turnedDown: 1, own: 1 });
  assert.deepEqual(c.problems, []);
});

test('finds approved services with no category saved, old or new', () => {
  const c = checkProvider(
    { uid: 'bob', services: ['Plumbing & Water', 'Mama Fua Care'], serviceVerifications: { mama_fua: v('mama_fua', 'verified'), plumbing_repairs: v('plumbing_repairs', 'verified') } },
    [v('tailoring_alterations', 'verified'), v('carpenter', 'pending'), v('driver', 'rejected')],
    requests, now,
  );
  assert.deepEqual(c.problems.map((p) => [p.id, p.old]), [['mama_fua', true], ['tailoring_alterations', false]]);
  assert.deepEqual(c.categories, ['Plumbing & Water']);
  assert.deepEqual(c.services.map((s) => s.id).sort(), ['carpenter', 'mama_fua', 'plumbing_repairs', 'tailoring_alterations']);
});

test('a new submission replaces the old approval of the same service', () => {
  const c = checkProvider({ uid: 'bob', serviceVerifications: { mama_fua: v('mama_fua', 'verified') } }, [v('mama_fua', 'pending')], [], now);
  assert.deepEqual(c.problems, []);
  assert.equal(c.services[0].standing, 'review');
});

test('suspended pros see nothing and do not count as cover for a category', () => {
  const bob = checkProvider({ uid: 'bob', services: ['Cleaning & Domestic'], suspended: true }, [], requests, now);
  assert.equal(bob.visible, 0);
  const cover = categoryCoverage([bob], requests, now).find((c) => c.category === 'Cleaning & Domestic');
  assert.deepEqual(cover, { category: 'Cleaning & Domestic', open: 1, providers: 0, unseen: 1 });
});
