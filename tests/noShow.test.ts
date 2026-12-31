import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_SHOW_REASON, apologyMailto, canReportNoShow, noShowComplaint } from '../src/lib/noShow';

const at = (s: string) => Date.parse(s);
const job = { id: 'j1', status: 'assigned', scheduledDate: '2027-02-10', providerId: 'bob', serviceType: 'Indoor Cleaning', acceptedAt: new Date('2027-02-09T10:00:00+03:00') };
const after = at('2027-02-11T00:01:00+03:00');

test('a missed visit can be reported from the day after the job, in Nairobi time', () => {
  assert.equal(canReportNoShow(job, at('2027-02-10T23:59:00+03:00')), false);
  assert.equal(canReportNoShow(job, after), true);
  for (const status of ['pending', 'accepted', 'completed', 'cancelled']) assert.equal(canReportNoShow({ ...job, status }, after), false);
  assert.equal(canReportNoShow({ ...job, scheduledDate: undefined }, after), false);
});

test('not when the provider started on the day; tapping Start job later does not hide it', () => {
  for (const status of ['in-progress', 'awaiting-confirmation']) {
    assert.equal(canReportNoShow({ ...job, status, startedAt: new Date('2027-02-10T09:00:00+03:00') }, after), false);
    assert.equal(canReportNoShow({ ...job, status, startedAt: new Date('2027-02-11T08:00:00+03:00') }, after), true);
    assert.equal(canReportNoShow({ ...job, status }, after), false);
  }
});

test('a job taken after its own date counts from the day it was taken; garments dropped off never do', () => {
  assert.equal(canReportNoShow({ ...job, acceptedAt: new Date('2027-02-11T00:00:30+03:00') }, after), false);
  assert.equal(canReportNoShow({ ...job, handover: 'drop_off' }, after), false);
  assert.equal(canReportNoShow({ ...job, handover: 'home_visit' }, after), true);
});

test('the report names the job and both people, and fits the rules', () => {
  const report = noShowComplaint(job, 'alice');
  assert.deepEqual([report.taskId, report.reporterId, report.targetId, report.reason, report.status], ['j1', 'alice', 'bob', NO_SHOW_REASON, 'new']);
  assert.ok(report.comment.length <= 1000);
});

test('the apology opens ready written, with awkward characters kept safe', () => {
  const url = new URL(apologyMailto('a+b@example.com', 'Ann & Joe', 'Indoor Cleaning'));
  assert.equal(decodeURIComponent(url.pathname), 'a+b@example.com');
  assert.match(url.searchParams.get('body') || '', /^Hello Ann & Joe,\r\n\r\nWe are sorry/);
});
