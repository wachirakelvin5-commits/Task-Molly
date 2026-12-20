/** Unit tests for the provider Home and Jobs pages (no emulator needed). */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { countJobsOn, earnedInMonth, jobStep, jobWhen, nextJob, slotStart } from '../src/lib/providerJobs';
import { hasPhoto, scenesForServices } from '../src/data/servicePhotos';

const TODAY = '2026-12-20';
const MORNING = 'Morning (08:30 AM - 11:30 AM)';
const AFTERNOON = 'Afternoon (02:00 PM - 05:00 PM)';
const job = (id: string, status: string, extra = {}) => ({ id, status, ...extra });

describe('provider jobs', () => {
  test('slots sort by when they start', () => {
    assert.equal(slotStart(MORNING), 8 * 60 + 30);
    assert.equal(slotStart(AFTERNOON), 14 * 60);
    assert.equal(slotStart('12:15 AM'), 15);
    assert.equal(slotStart('12:00 PM'), 12 * 60);
    assert.equal(slotStart(undefined), 24 * 60);
  });

  test('the next job is work under way, then the soonest confirmed job, then an offer', () => {
    const offer = job('offer', 'accepted', { scheduledDate: '2026-12-19' });
    const later = job('later', 'assigned', { scheduledDate: TODAY, scheduledTimeSlot: AFTERNOON });
    const sooner = job('sooner', 'assigned', { scheduledDate: TODAY, scheduledTimeSlot: MORNING });
    const undated = job('undated', 'assigned');
    const started = job('started', 'in-progress', { scheduledDate: '2026-12-25' });
    assert.equal(nextJob([undated, offer, later, sooner, started])?.id, 'started');
    assert.equal(nextJob([undated, offer, later, sooner])?.id, 'sooner');
    assert.equal(nextJob([undated, offer])?.id, 'undated');
    assert.equal(nextJob([offer])?.id, 'offer');
    assert.equal(nextJob([job('a', 'awaiting-confirmation'), job('b', 'completed')]), null);
  });

  test('only confirmed or started jobs count for today', () => {
    const on = { scheduledDate: TODAY };
    assert.equal(countJobsOn([job('a', 'assigned', on), job('b', 'in-progress', on), job('c', 'accepted', on), job('d', 'assigned', { scheduledDate: '2026-12-21' })], TODAY), 2);
  });

  test('earnings this month are what the provider kept from jobs signed off this month', () => {
    const done = (completedAt: Date, status = 'completed') => job('x', status, { providerId: 'p', clientPrice: 1000, completedAt });
    const jobs = [done(new Date(2026, 11, 1)), done(new Date(2026, 11, 20)), done(new Date(2026, 10, 30)), done(new Date(2025, 11, 5)), done(new Date(2026, 11, 2), 'cancelled')];
    assert.deepEqual(earnedInMonth(jobs, new Date(2026, 11, 20)), { total: 1700, count: 2 });
  });

  test('the next step follows the status, with its own words for tailoring', () => {
    const tailoring = { serviceCategory: 'Tailoring & Alterations' };
    assert.equal(jobStep(job('a', 'assigned'))?.label, 'Start job');
    assert.equal(jobStep(job('a', 'in-progress'))?.kind, 'complete');
    assert.equal(jobStep(job('a', 'assigned', tailoring))?.label, 'Garments received');
    assert.equal(jobStep(job('a', 'in-progress', tailoring))?.label, 'Garments ready');
    assert.equal(jobStep(job('a', 'accepted')), null);
    assert.equal(jobStep(job('a', 'awaiting-confirmation')), null);
  });

  test('times read naturally', () => {
    assert.equal(jobWhen(job('a', 'assigned', { scheduledDate: TODAY, scheduledTimeSlot: AFTERNOON, scheduledTime: 'x' }), TODAY), 'Today, 02:00 PM - 05:00 PM');
    assert.equal(jobWhen(job('a', 'assigned', { scheduledDate: '2026-12-21', scheduledTimeSlot: AFTERNOON, scheduledTime: 'Mon 21 Dec' }), TODAY), 'Mon 21 Dec');
    assert.equal(jobWhen(job('a', 'assigned'), TODAY), 'Time to be agreed');
  });
});

describe('provider background photos', () => {
  const categoryOf = (id: string) => ({ electrical_solar: 'Electrical & Solar', security_cctv: 'Electrical & Solar', plumbing_repairs: 'Plumbing & Water' })[id];
  const photos = (ids: string[], categories: string[]) => scenesForServices(ids, categories, categoryOf).map((s) => s.id);
  const [electrician] = photos(['electrical_solar'], []);
  const [plumber] = photos(['plumbing_repairs'], []);

  test('one service shows its own photo and nothing else', () => {
    assert.deepEqual(photos(['electrical_solar'], ['Electrical & Solar']), [electrician]);
    assert.notEqual(electrician, plumber);
  });

  test('several services show one photo each', () => {
    assert.deepEqual(photos(['electrical_solar', 'plumbing_repairs'], ['Electrical & Solar', 'Plumbing & Water']), [electrician, plumber]);
    assert.equal(photos(['electrical_solar', 'security_cctv'], ['Electrical & Solar']).length, 2);
  });

  test('a category without an approved service still gets a photo, and there is always one', () => {
    assert.deepEqual(photos(['electrical_solar'], ['Electrical & Solar', 'Plumbing & Water']), [electrician, plumber]);
    assert.equal(photos([], []).length, 1);
    assert.equal(photos(['other'], []).length, 1);
    assert.equal(photos(['moving_cleaning', 'office_cleaning'], []).length, 1);
  });

  test('every service a provider can offer has a photo', async () => {
    const { readFileSync } = await import('node:fs');
    const catalog = readFileSync(new URL('../src/data/serviceCatalog.ts', import.meta.url), 'utf8');
    const ids = [...catalog.matchAll(/\{ id: '([a-z_]+)', name:/g)].map((m) => m[1]).filter((id) => id !== 'other');
    assert.ok(ids.length > 25);
    assert.deepEqual(ids.filter((id) => !hasPhoto(id)), []);
  });
});
