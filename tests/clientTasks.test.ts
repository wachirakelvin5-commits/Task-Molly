/** Unit tests for how a client's tasks are grouped and ordered (no emulator needed). */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { firstName, homeTasks, needsClientAction, stepsDone, tabForRequest } from '../src/lib/clientTasks';

const request = (id: string, status: string, extra = {}) => ({ id, status, ...extra });

describe('client tasks', () => {
  test('only an offer or finished work needs the client', () => {
    assert.equal(needsClientAction(request('a', 'accepted')), true);
    assert.equal(needsClientAction(request('b', 'awaiting-confirmation')), true);
    assert.equal(needsClientAction(request('c', 'awaiting-confirmation', { issueReportedAt: 1 })), false);
    for (const status of ['pending', 'assigned', 'in-progress', 'completed', 'cancelled']) {
      assert.equal(needsClientAction(request('d', status)), false, status);
    }
  });

  test('a job stays under New Tasks until the client confirms the pro', () => {
    assert.equal(tabForRequest(request('a', 'accepted')), 'new');
    assert.equal(tabForRequest(request('b', 'assigned')), 'ongoing');
    assert.equal(tabForRequest(request('c', 'cancelled')), 'history');
  });

  test('Home shows what needs action, then ongoing, then waiting, and never history', () => {
    const list = [
      request('waiting', 'pending'),
      request('done', 'completed'),
      request('ongoing', 'in-progress'),
      request('offer', 'accepted'),
      request('signoff', 'awaiting-confirmation'),
    ];
    assert.deepEqual(homeTasks(list, 10).map((r) => r.id), ['offer', 'signoff', 'ongoing', 'waiting']);
    assert.deepEqual(homeTasks(list).map((r) => r.id), ['offer', 'signoff', 'ongoing']);
    assert.deepEqual(homeTasks([]), []);
  });

  test('progress steps follow the status', () => {
    assert.deepEqual(['pending', 'accepted', 'assigned', 'in-progress', 'awaiting-confirmation', 'completed'].map(stepsDone), [1, 1, 2, 2, 3, 4]);
  });

  test('first name copes with missing and padded names', () => {
    assert.equal(firstName('  Wanjiru Kamau '), 'Wanjiru');
    assert.equal(firstName(''), null);
    assert.equal(firstName(undefined), null);
  });
});
