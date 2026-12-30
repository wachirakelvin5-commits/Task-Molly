import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chargeFor } from '../src/lib/requestModel';

test('a completed job is charged KES 45 to the client and KES 50 to the provider', () => {
  assert.equal(chargeFor({ status: 'completed' }, 'client'), 45);
  assert.equal(chargeFor({ status: 'completed' }, 'provider'), 50);
});

test('nothing is charged before the job is completed, or when it is cancelled', () => {
  for (const status of ['pending', 'accepted', 'assigned', 'in-progress', 'awaiting-confirmation', 'cancelled']) {
    assert.equal(chargeFor({ status }, 'client'), 0);
    assert.equal(chargeFor({ status }, 'provider'), 0);
  }
});
