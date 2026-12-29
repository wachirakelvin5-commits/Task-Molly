import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockTime, normalizeClock, to12Hour } from '../src/lib/clockTime';

test('a typed time is tidied to h:mm', () => {
  for (const [typed, want] of [['9', '9:00'], ['930', '9:30'], ['9:30', '9:30'], ['09.30', '9:30'], [' 12 05 ', '12:05'], ['1245', '12:45']]) {
    assert.equal(normalizeClock(typed), want);
  }
});

test('anything that is not a 12-hour time is refused', () => {
  for (const typed of ['', '0:30', '13:00', '1430', '9:60', '9:3', 'nine', '9:30pm']) assert.equal(normalizeClock(typed), null, typed);
});

test('AM or PM must be chosen', () => {
  assert.equal(clockTime('930', null), null);
  assert.equal(clockTime('930', 'PM'), '9:30 PM');
  assert.equal(clockTime('14:00', 'PM'), null);
});

test('saved 24-hour times are shown on the 12-hour clock', () => {
  assert.equal(to12Hour('00:05'), '12:05 AM');
  assert.equal(to12Hour('12:00'), '12:00 PM');
  assert.equal(to12Hour('14:30'), '2:30 PM');
  assert.equal(to12Hour('soon'), 'soon');
});
