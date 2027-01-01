import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasStartTime, liveStatus } from '../src/lib/jobStart';
import { getStage, normalizeRequest, stageSince } from '../src/lib/adminMetrics';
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
  assert.match(report.comment, /had not marked it complete/);
  assert.match(noShowComplaint({ ...job, status: 'awaiting-confirmation' }, 'alice').comment, /had marked it complete/);
});

test('the apology opens ready written, with awkward characters kept safe', () => {
  const url = new URL(apologyMailto('a+b@example.com', 'Ann & Joe', 'Indoor Cleaning'));
  assert.equal(decodeURIComponent(url.pathname), 'a+b@example.com');
  assert.match(url.searchParams.get('body') || '', /^Hello Ann & Joe,\r\n\r\nWe are sorry/);
});

test('an accepted job is in progress from its start time, and only then', () => {
  assert.deepEqual([liveStatus(job, at('10T10:59:59')), liveStatus(job, at('10T11:00:00'))], ['assigned', 'in-progress']);
  assert.equal(liveStatus({ ...job, acceptedAt: new Date(at('10T11:30:00')) }, at('10T11:30:00')), 'in-progress');
  for (const status of ['pending', 'accepted', 'awaiting-confirmation', 'completed', 'cancelled']) assert.equal(liveStatus({ ...job, status }, at('12T09:00:00')), status);
  // Dropped-off garments wait for the tailor; no date, nothing to go by.
  assert.equal(liveStatus({ ...job, handover: 'drop_off' }, at('12T09:00:00')), 'assigned');
  assert.equal(liveStatus({ ...job, scheduledDate: undefined }, at('12T09:00:00')), 'assigned');
  assert.deepEqual([hasStartTime(job), hasStartTime({ ...job, scheduledTimeSlot: 'Morning' })], [true, false]);
});

test('never reportable while the job still shows as accepted', () => {
  for (const extra of [{}, { handover: 'drop_off' }, { handover: 'collect' }, { scheduledTimeSlot: undefined }, { scheduledDate: undefined }]) {
    for (let m = 0; m < 3 * 24 * 60; m += 5) {
      const now = at('09T12:00:00') + m * 6e4;
      if (liveStatus({ ...job, ...extra }, now) === 'assigned') assert.equal(canReportNoShow({ ...job, ...extra }, now), false);
    }
  }
});

test('the admin site shows it in progress from the same moment', () => {
  const r = normalizeRequest('j1', job);
  assert.deepEqual([getStage(r, at('10T10:59:00')), getStage(r, at('10T11:00:00'))], ['assigned', 'in-progress']);
  assert.equal(stageSince(r, at('10T12:00:00'))?.getTime(), at('10T11:00:00'));
  assert.equal(normalizeRequest('j1', { ...job, status: 'completed', startedAt: new Date(at('10T14:00:00')) }).startedAt?.getTime(), at('10T11:00:00'));
});
