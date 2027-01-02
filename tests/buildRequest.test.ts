/** Unit tests for "Build Your Own Requests" (no emulator needed). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SERVICES, chargeNote, missingDetails, servicesLabel, toggleService } from '../src/lib/buildRequest';
import { BUILD_YOUR_OWN, CLIENT_CHOICES, PROVIDER_LIST_SERVICES, REQUEST_SERVICES } from '../src/data/serviceCatalog';

const [errand, shopping, grocery] = REQUEST_SERVICES;

test('it is listed first for clients, just before Errand Runner, and never for providers', () => {
  assert.deepEqual(CLIENT_CHOICES.slice(0, 2).map((s) => s.name), ['Build Your Own Requests', 'Errand Runner']);
  assert.equal(CLIENT_CHOICES.at(-1)!.id, 'other');
  for (const list of [REQUEST_SERVICES, PROVIDER_LIST_SERVICES]) assert.equal(list.some((s) => s.id === BUILD_YOUR_OWN.id), false);
});

test('tapping picks a service, tapping again drops it, up to the limit', () => {
  assert.deepEqual(toggleService(toggleService([], errand), shopping), [errand, shopping]);
  assert.deepEqual(toggleService([errand, shopping], errand), [shopping]);
  const full = REQUEST_SERVICES.slice(0, MAX_SERVICES);
  assert.equal(toggleService(full, REQUEST_SERVICES[MAX_SERVICES]), full);
  assert.equal(toggleService(full, full[0]).length, MAX_SERVICES - 1);
});

test('every picked service must say what is needed', () => {
  assert.equal(missingDetails([], {}), 'Please tap the services you need');
  assert.equal(missingDetails([errand, grocery], { [errand.id]: 'Pay water bill', [grocery.id]: '  ' }), 'Please fill in: Grocery & Fruits Shopping');
  assert.equal(missingDetails([errand], { [errand.id]: 'Pay water bill' }), null);
});

test('the charge is shown before sending', () => {
  assert.equal(servicesLabel(1), '1 service');
  assert.match(chargeNote(3), /KES 45 per service, KES 135 in total/);
  assert.match(chargeNote(1), /KES 45, paid once/);
});
