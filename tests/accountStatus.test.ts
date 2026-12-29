/**
 * Account status helpers used by the admin Accounts page. Run with: npm run test:metrics
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ADMIN_ONLY_ACCOUNT_FIELDS, accountState, closedAccountStub, isBlockedAccount, matchesSearch, suspendFields,
  verificationCounts,
} from '../src/lib/accountStatus';

describe('accountState', () => {
  test('active unless suspended or closed', () => {
    assert.equal(accountState({}), 'active');
    assert.equal(accountState(null), 'active');
    assert.equal(accountState({ suspended: true }), 'suspended');
    assert.equal(accountState({ suspended: true, deleted: true }), 'closed');
    assert.equal(isBlockedAccount({ suspended: false }), false);
    assert.equal(isBlockedAccount({ deleted: true }), true);
  });
});

describe('suspendFields', () => {
  test('stamps who and when, with a default reason', () => {
    const f = suspendFields('  ', 'admin@x.com', new Date('2026-12-29T10:00:00Z'));
    assert.deepEqual(f, {
      suspended: true,
      suspendedAt: '2026-12-29T10:00:00.000Z',
      suspendedBy: 'admin@x.com',
      suspendReason: 'Suspended by Task Molly',
    });
    assert.equal(suspendFields('x'.repeat(900), 'a').suspendReason.length, 500);
  });
});

describe('closedAccountStub', () => {
  test('keeps the role and ID but no personal details', () => {
    const stub = closedAccountStub(
      { uid: 'u1', role: 'tasker', email: 'p@x.com', phone: '0712', displayName: 'Pat', location: 'Kilimani', services: ['Plumbing & Water'] },
      'admin@x.com',
      new Date('2026-12-29T10:00:00Z'),
    );
    assert.equal(stub.uid, 'u1');
    assert.equal(stub.role, 'tasker');
    assert.equal(stub.email, '');
    assert.equal(stub.deleted, true);
    assert.equal(stub.suspended, true);
    const text = JSON.stringify(stub);
    for (const secret of ['p@x.com', '0712', 'Pat', 'Kilimani', 'Plumbing']) assert.equal(text.includes(secret), false, secret);
  });
});

describe('matchesSearch', () => {
  const u = { uid: 'abc123', displayName: 'Jane Wanjiku', email: 'jane@example.com', phone: '+254 712 345 678', location: 'Westlands' };
  test('matches name, email, location, ID and phone digits', () => {
    assert.equal(matchesSearch(u, ''), true);
    assert.equal(matchesSearch(u, 'wanjiku'), true);
    assert.equal(matchesSearch(u, 'JANE@'), true);
    assert.equal(matchesSearch(u, 'westl'), true);
    assert.equal(matchesSearch(u, 'abc1'), true);
    assert.equal(matchesSearch(u, '712345'), true);
    assert.equal(matchesSearch(u, 'otieno'), false);
  });
});

describe('verificationCounts', () => {
  test('counts each provider by status', () => {
    const c = verificationCounts([
      { uid: 'a', status: 'pending' },
      { uid: 'a', status: 'verified' },
      { uid: 'a', status: 'pending' },
      { uid: 'b', status: 'rejected' },
      { uid: '', status: 'pending' },
    ]);
    assert.deepEqual(c.get('a'), { pending: 2, verified: 1, rejected: 0 });
    assert.deepEqual(c.get('b'), { pending: 0, verified: 0, rejected: 1 });
    assert.equal(c.size, 2);
  });
});

describe('admin-only fields match firestore.rules', () => {
  test('the rules list the same fields', () => {
    const rules = readFileSync('firestore.rules', 'utf8');
    const m = rules.match(/function adminOnlyAccountFields\(\) \{\s*return \[([^\]]*)\]/);
    assert.ok(m, 'adminOnlyAccountFields() not found in firestore.rules');
    const inRules = m![1].split(',').map((s) => s.trim().replace(/'/g, ''));
    assert.deepEqual(inRules, [...ADMIN_ONLY_ACCOUNT_FIELDS]);
  });
});
