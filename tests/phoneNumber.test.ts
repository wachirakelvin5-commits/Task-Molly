import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tidyPhone } from '../src/lib/phoneNumber';

test('Kenyan numbers are accepted however they are typed', () => {
  for (const typed of ['0712345678', '0712 345 678', '+254712345678', '254 712 345 678', '712345678', '+254 0712-345-678', '(0712) 345678']) {
    assert.equal(tidyPhone(typed), '0712 345 678', typed);
  }
  assert.equal(tidyPhone('0112345678'), '0112 345 678');
});

test('incomplete or mistyped numbers are refused', () => {
  for (const typed of ['', '   ', '0712', '071234567', '07123456789', '0212345678', '+25471234567', 'call me 0712345678', undefined, null]) {
    assert.equal(tidyPhone(typed), null, String(typed));
  }
});

test('numbers from other countries need the + and code', () => {
  assert.equal(tidyPhone('+44 7911 123456'), '+447911123456');
  assert.equal(tidyPhone('447911123456'), null);
});

test('a tidied number stays the same when tidied again', () => {
  for (const n of ['0712 345 678', '+447911123456']) assert.equal(tidyPhone(n), n);
});
