import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INFO_CARDS } from '../src/data/infoCards';
import { CLIENT_SERVICE_CHARGE_KES, showsServiceCharge } from '../src/lib/requestModel';

test('the corner menu lists the landing placards from Get to Know Us to Fun Facts', () => {
  assert.deepEqual(INFO_CARDS.map((c) => c.title), [
    'Get to Know Us', 'How to reach us', 'Terms of Service', 'Privacy Policy', 'Open Forum', 'Fun Facts',
  ]);
});

test('client tasks show the KES 45 service charge, except cancelled ones', () => {
  assert.equal(CLIENT_SERVICE_CHARGE_KES, 45);
  assert.equal(showsServiceCharge({ status: 'pending' }), true);
  assert.equal(showsServiceCharge({ status: 'completed' }), true);
  assert.equal(showsServiceCharge({ status: 'cancelled' }), false);
});
