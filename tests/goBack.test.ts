import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasEarlierPage } from '../src/lib/useGoBack';

test('goes back only when there is an earlier page in the app', () => {
  assert.equal(hasEarlierPage({ idx: 2, key: 'a' }), true);
  assert.equal(hasEarlierPage({ idx: 0, key: 'a' }), false);
  assert.equal(hasEarlierPage(null), false);
  assert.equal(hasEarlierPage({}), false);
});
