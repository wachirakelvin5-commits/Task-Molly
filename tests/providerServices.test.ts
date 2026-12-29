import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serviceStanding } from '../src/lib/providerServices';

test('a service is only active when its category is on the provider\'s record', () => {
  const granted = ['Plumbing & Water'];
  assert.equal(serviceStanding({ status: 'verified' }, 'Plumbing & Water', granted), 'active');
  assert.equal(serviceStanding({ status: 'verified' }, 'Cleaning & Domestic', granted), 'resend');
  assert.equal(serviceStanding({ status: 'verified' }, 'Plumbing & Water', ['Plumbing']), 'resend');
  assert.equal(serviceStanding({ status: 'verified' }, undefined, granted), 'resend');
  assert.equal(serviceStanding({ status: 'pending' }, 'Plumbing & Water', granted), 'review');
  assert.equal(serviceStanding({ status: 'rejected' }, 'Plumbing & Water', granted), 'none');
  assert.equal(serviceStanding(undefined, 'Plumbing & Water', granted), 'none');
});
