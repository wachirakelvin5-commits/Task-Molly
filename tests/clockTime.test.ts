import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOURS_OF_DAY, isPastSchedule, to12Hour } from '../src/lib/clockTime';

test('the time list has every hour of the day, midnight to 11 PM', () => {
  assert.equal(new Set(HOURS_OF_DAY).size, 24);
  assert.deepEqual([0, 1, 11, 12, 13, 23].map((h) => HOURS_OF_DAY[h]), ['12:00 AM', '1:00 AM', '11:00 AM', '12:00 PM', '1:00 PM', '11:00 PM']);
});

test('saved 24-hour times are shown on the 12-hour clock', () => {
  assert.equal(to12Hour('00:05'), '12:05 AM');
  assert.equal(to12Hour('12:00'), '12:00 PM');
  assert.equal(to12Hour('14:30'), '2:30 PM');
  assert.equal(to12Hour('soon'), 'soon');
});

test('a schedule has passed only after its time, or after the whole day when no clear time is saved', () => {
  const now = new Date(2026, 11, 29, 14, 0);
  const past = (scheduledDate?: string, scheduledTimeSlot?: string) => isPastSchedule({ scheduledDate, scheduledTimeSlot }, now);
  assert.equal(past('2026-12-29', '1:59 PM'), true);
  assert.equal(past('2026-12-29', '12:30 AM'), true);
  assert.equal(past('2026-12-29', '2:01 PM'), false);
  assert.equal(past('2026-12-29', 'Morning (08:30 AM - 11:30 AM)'), false);
  assert.equal(past('2026-12-28'), true);
  assert.equal(past(), false);
});
