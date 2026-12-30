import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cookingMenu } from '../src/lib/cookingMenu';
import { composeDescription, journeyFields } from '../src/lib/requestJourney';

const preferences = { protein: ['Chicken', 'Fish'], carbs: ['Ugali'] };
const saved = (words: string, notes: string, months: 3 | null, prefs: Record<string, string[]> = preferences) => ({
  serviceId: 'cook_meal',
  serviceType: 'Cook & Meal Preparation',
  description: composeDescription({ serviceId: 'cook_meal', description: words, preferences: prefs, notes, premiumMonths: months, startLabel: 'Sat 2 Jan' }),
  ...journeyFields('cook_meal', prefs, months),
});

test('dishes and notes come out of a saved cooking request, apart from the client\'s own words', () => {
  assert.deepEqual(cookingMenu(saved('Family dinners', 'Pilau on Fridays', null)), {
    dishes: [
      { label: 'Protein', value: 'Chicken, Fish' },
      { label: 'Carbs', value: 'Ugali' },
      { label: 'Notes', value: 'Pilau on Fridays' },
    ],
    words: 'Family dinners',
  });
});

test('the premium plan stays with the words, and typed notes alone are enough', () => {
  assert.equal(cookingMenu(saved('Family dinners', '', 3))?.words, 'Premium plan: 3 months, starting Sat 2 Jan\n\nFamily dinners');
  assert.deepEqual(cookingMenu(saved('', 'Biryani', null, {})), { dishes: [{ label: 'Notes', value: 'Biryani' }], words: '' });
});

test('dietary needs come first', () => {
  const menu = cookingMenu(saved('', '', null, { ...preferences, diet: ['Nut allergy'] }));
  assert.deepEqual(menu?.dishes.map((d) => d.label), ['Dietary needs', 'Protein', 'Carbs']);
});

test('nothing for other services, or when no dishes were given', () => {
  assert.equal(cookingMenu({ ...saved('Hi', 'x', null), serviceId: 'indoor_cleaning', serviceType: 'Indoor Cleaning' }), null);
  assert.equal(cookingMenu(saved('Just lunch', '', null, {})), null);
});
