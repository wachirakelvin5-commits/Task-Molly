import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  togglePreference, cleanPreferences, preferenceLines, composeDescription, journeyFields, PREMIUM_MONTHS, premiumLabel,
} from '../src/lib/requestJourney';
import { SERVICE_JOURNEYS, journeyFor } from '../src/data/serviceJourneys';
import { findService } from '../src/data/serviceCatalog';

test('tailored steps exist for the first five services, each on a real service', () => {
  assert.deepEqual(Object.keys(SERVICE_JOURNEYS).sort(),
    ['cook_meal', 'errand_runner', 'grocery_shopping', 'indoor_cleaning', 'mama_fua']);
  for (const id of Object.keys(SERVICE_JOURNEYS)) assert.ok(findService(id), id);
  const cook = journeyFor('cook_meal')!;
  assert.deepEqual(cook.groups.map((g) => g.label).slice(1, 4), ['Protein', 'Carbs', 'Veggies']);
  assert.equal(journeyFor('plumbing_repairs'), null);
  for (const j of Object.values(SERVICE_JOURNEYS)) assert.ok(j.groups.length <= 12);
});

test('tapping options: pick-one swaps, pick-many toggles', () => {
  let p = togglePreference({}, 'protein', 'Chicken', 'many');
  p = togglePreference(p, 'protein', 'Fish', 'many');
  assert.deepEqual(p.protein, ['Chicken', 'Fish']);
  p = togglePreference(p, 'protein', 'Chicken', 'many');
  assert.deepEqual(p.protein, ['Fish']);
  p = togglePreference(p, 'people', '1\u20132 people', 'one');
  p = togglePreference(p, 'people', '3\u20134 people', 'one');
  assert.deepEqual(p.people, ['3\u20134 people']);
  p = togglePreference(p, 'people', '3\u20134 people', 'one');
  assert.equal(p.people, undefined);
});

test('only offered options are kept, in order, and written for providers', () => {
  const prefs = { protein: ['Fish', 'Chicken', 'Unicorn'], carbs: ['Ugali'], made_up: ['x'] };
  assert.deepEqual(cleanPreferences('cook_meal', prefs), { protein: ['Chicken', 'Fish'], carbs: ['Ugali'] });
  assert.deepEqual(preferenceLines('cook_meal', prefs), ['Protein: Chicken, Fish', 'Carbs: Ugali']);
  assert.deepEqual(cleanPreferences('plumbing_repairs', prefs), {});
});

test('description: premium plan, own words, choices, notes', () => {
  const d = composeDescription({
    serviceId: 'cook_meal', description: 'Family dinners', preferences: { protein: ['Fish'] },
    notes: 'No chilli', premiumMonths: 3, startLabel: 'Mon 5 Jan',
  });
  assert.equal(d, 'Premium plan: 3 months, starting Mon 5 Jan\n\nFamily dinners\n\nYour choices:\n\u2022 Protein: Fish\n\nNotes: No chilli');
  assert.ok(composeDescription({ serviceId: 'x', description: 'y'.repeat(5000) }).length <= 2000);
});

test('a 12-month plan reads as 1 year', () => {
  assert.equal(premiumLabel(12), '1 year');
  assert.equal(premiumLabel(1), '1 month');
  assert.equal(premiumLabel(6), '6 months');
});

test('extra request fields', () => {
  assert.deepEqual(PREMIUM_MONTHS, [1, 3, 6, 12]);
  assert.deepEqual(journeyFields('cook_meal', {}, null), {});
  assert.deepEqual(journeyFields('cook_meal', { carbs: ['Rice'] }, 6),
    { preferences: { carbs: ['Rice'] }, requestKind: 'premium', durationMonths: 6, urgency: 'Premium (6 months)' });
});
