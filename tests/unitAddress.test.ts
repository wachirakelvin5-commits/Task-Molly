import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinUnit, splitUnit } from '../src/lib/unitAddress';

test('a request needs both the apartment name and the house number', () => {
  assert.equal(joinUnit({ apartment: 'Greenwood Court', house: '' }), '');
  assert.equal(joinUnit({ apartment: '  ', house: '12' }), '');
  assert.equal(joinUnit({ apartment: 'Greenwood Court', house: '12' }), 'Greenwood Court, House 12');
  assert.equal(joinUnit({ apartment: 'Riverside Flats', house: 'B4' }), 'Riverside Flats, House B4');
  assert.equal(joinUnit({ apartment: 'Riverside Flats', house: 'Block C, 3rd floor' }), 'Riverside Flats, Block C, 3rd floor');
});

test('a saved address fills the two boxes again', () => {
  assert.deepEqual(splitUnit('Greenwood Court, House 12'), { apartment: 'Greenwood Court', house: '12' });
  assert.deepEqual(splitUnit(joinUnit({ apartment: 'Riverside Flats', house: 'B4' })), { apartment: 'Riverside Flats', house: 'B4' });
  // Saved before the split: the house number has to be added once.
  assert.deepEqual(splitUnit('Greenwood Court'), { apartment: 'Greenwood Court', house: '' });
  assert.deepEqual(splitUnit(''), { apartment: '', house: '' });
});
