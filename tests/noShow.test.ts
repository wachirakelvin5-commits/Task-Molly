import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_SHOW_REASON, apologyMailto, canReportNoShow, noShowComplaint } from '../src/lib/noShow';

const at = (s: string) => Date.parse(`2027-02-${s}+03:00`);
const job = { id: 'j1', status: 'assigned', scheduledDate: '2027-02-10', scheduledTimeSlot: '11:00 AM', providerId: 'bob', serviceType: 'Indoor Cleaning', acceptedAt: new Date(at('09T10:00:00')) };

test('offered from 10 minutes after the start time, also once the provider taps Start job', () => {
  for (const status of ['assigned', 'in-progress']) {
    assert.equal(canReportNoShow({ ...job, status }, at('10T11:09:59')), false);
    assert.equal(canReportNoShow({ ...job, status, startedAt: new Date(at('10T11:05:00')) }, at('10T11:10:00')), true);
    assert.equal(canReportNoShow({ ...job, status }, at('12T09:00:00')), true);
  }
  for (const status of ['pending', 'accepted', 'completed', 'cancelled']) assert.equal(canReportNoShow({ ...job, status }, at('10T12:00:00')), false);
});

test('midnight, noon and requests without a clear time', () => {
  const from = (scheduledTimeSlot: string | undefined, time: string) => canReportNoShow({ ...job, scheduledTimeSlot }, at(time));
  assert.deepEqual([from('12:00 AM', '10T00:09:00'), from('12:00 AM', '10T00:10:00')], [false, true]);
  assert.deepEqual([from('12:00 PM', '10T12:09:00'), from('12:00 PM', '10T12:10:00')], [false, true]);
  assert.deepEqual([from(undefined, '10T23:59:00'), from(undefined, '11T00:09:00')], [false, true]);
  assert.equal(canReportNoShow({ ...job, scheduledDate: undefined }, at('12T09:00:00')), false);
});

test('a provider who takes the job after its start time gets 10 minutes from then', () => {
  const late = { ...job, acceptedAt: new Date(at('10T11:30:00')) };
  assert.deepEqual([canReportNoShow(late, at('10T11:39:00')), canReportNoShow(late, at('10T11:40:00'))], [false, true]);
});

test('once marked complete, only when it was started after its day', () => {
  const done = { ...job, status: 'awaiting-confirmation' };
  assert.equal(canReportNoShow({ ...done, startedAt: new Date(at('10T11:30:00')) }, at('11T09:00:00')), false);
  assert.equal(canReportNoShow({ ...done, startedAt: new Date(at('11T08:00:00')) }, at('11T09:00:00')), true);
  assert.equal(canReportNoShow(done, at('11T09:00:00')), false);
});

test('not when the client brings the garments, or says the tailor has them', () => {
  assert.equal(canReportNoShow({ ...job, handover: 'drop_off' }, at('10T12:00:00')), false);
  assert.equal(canReportNoShow({ ...job, handover: 'collect' }, at('10T12:00:00')), true);
  assert.equal(canReportNoShow({ ...job, handover: 'collect', status: 'in-progress', handoverConfirmedAt: new Date() }, at('10T12:00:00')), false);
});

test('the report names the job and both people, and fits the rules', () => {
  const report = noShowComplaint(job, 'alice');
  assert.deepEqual([report.taskId, report.reporterId, report.targetId, report.reason, report.status], ['j1', 'alice', 'bob', NO_SHOW_REASON, 'new']);
  assert.ok(report.comment.length <= 1000);
  assert.match(report.comment, /had not tapped Start job/);
  assert.match(noShowComplaint({ ...job, startedAt: new Date(at('10T11:05:00')) }, 'alice').comment, /tapped Start job on 10 Feb, 11:05/);
});

test('the apology opens ready written, with awkward characters kept safe', () => {
  const url = new URL(apologyMailto('a+b@example.com', 'Ann & Joe', 'Indoor Cleaning'));
  assert.equal(decodeURIComponent(url.pathname), 'a+b@example.com');
  assert.match(url.searchParams.get('body') || '', /^Hello Ann & Joe,\r\n\r\nWe are sorry/);
});
