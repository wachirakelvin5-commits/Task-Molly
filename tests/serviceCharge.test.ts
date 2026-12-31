import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amountFor, canCloseForProvider, dueDay, isHeld, isOverdue, owesCharge, findMpesaCode, unpaidCharges, type ChargePayment } from '../src/lib/serviceCharge';

const at = (s: string) => Date.parse(s);
const job = { id: 'j1', status: 'assigned', scheduledDate: '2027-02-10' };
const after = at('2027-02-11T00:01:00+03:00');

test('a provider is held from the day after the job, in Nairobi time', () => {
  assert.equal(isHeld(job, 'provider', at('2027-02-10T23:59:00+03:00')), false);
  assert.equal(isHeld(job, 'provider', after), true);
  assert.equal(isHeld({ ...job, status: 'in-progress' }, 'provider', after), true);
  for (const status of ['pending', 'accepted', 'awaiting-confirmation', 'completed', 'cancelled']) assert.equal(isHeld({ ...job, status }, 'provider', after), false);
});

test('a client is held once the job is marked complete, also after reporting a problem', () => {
  assert.equal(isHeld({ ...job, status: 'awaiting-confirmation' }, 'client'), true);
  assert.equal(isHeld({ ...job, status: 'awaiting-confirmation', issueReportedAt: new Date() }, 'client'), true);
  assert.equal(isHeld(job, 'client', after), false);
  assert.equal(canCloseForProvider(job, after), true);
});

test('tailoring counts from the ready date, premium from the end of the plan', () => {
  assert.equal(dueDay({ ...job, serviceCategory: 'Tailoring & Alterations', readyBy: '2027-02-20' }), '2027-02-20');
  assert.equal(dueDay({ ...job, durationMonths: 3 }), '2027-05-10');
  assert.equal(dueDay({ ...job, acceptedAt: new Date('2027-02-11T00:30:00+03:00') }), '2027-02-11');
  assert.equal(isOverdue({ status: 'assigned' }, after), false);
});

test('charges: provider from marking complete, client from confirming, none before the start date', () => {
  const done = new Date('2027-01-05T10:00:00Z');
  assert.equal(owesCharge({ status: 'awaiting-confirmation', providerCompletedAt: done }, 'provider'), true);
  assert.equal(owesCharge({ status: 'awaiting-confirmation', providerCompletedAt: done }, 'client'), false);
  assert.equal(owesCharge({ status: 'completed', completedAt: done }, 'client'), true);
  assert.equal(owesCharge({ status: 'cancelled', providerCompletedAt: done }, 'provider'), false);
  assert.equal(owesCharge({ status: 'completed', completedAt: new Date('2026-12-31T22:00:00+03:00') }, 'client'), false);
  assert.equal(owesCharge({ status: 'completed', completedAt: new Date('2026-12-31T22:30:00+03:00') }, 'client'), true);
  assert.deepEqual([amountFor('client'), amountFor('provider')], [45, 50]);
});

test('a code clears the charge until an admin says it was not found', () => {
  const jobs = [{ id: 'j1', status: 'completed', completedAt: new Date('2027-01-05T10:00:00Z') }];
  const pay = (status: ChargePayment['status'], side: 'client' | 'provider' = 'client') => [{ code: 'UA12BC34DE', requestId: 'j1', side, payerId: 'a', amount: 45, status }];
  assert.equal(unpaidCharges(jobs, [], 'client').length, 1);
  assert.equal(unpaidCharges(jobs, pay('submitted'), 'client').length, 0);
  assert.equal(unpaidCharges(jobs, pay('received'), 'client').length, 0);
  assert.equal(unpaidCharges(jobs, pay('submitted', 'provider'), 'client').length, 1);
  assert.equal(unpaidCharges(jobs, pay('not_found'), 'client')[0].rejectedCode, 'UA12BC34DE');
});

test('finds the M-Pesa code in a whole message or typed alone', () => {
  const rest = 'Ksh45.00 sent to MOREEN  MWANGI 0706220959 on 1/1/27 at 9:30 AM. New M-PESA balance is Ksh1,200.00. Transaction cost, Ksh0.00.';
  for (const typed of [' ua12bc34de ', 'UA12 BC34 DE', `UA12BC34DE Confirmed. ${rest}`, `UA12BC34DE Confirmed.${rest}`, `ua12bc34deConfirmed. ${rest}`, `MPESA: UA12BC34DE Confirmed. ${rest}`, `\n"UA12BC34DE Confirmed." ${rest}`]) {
    assert.equal(findMpesaCode(typed), 'UA12BC34DE', typed);
  }
  assert.equal(findMpesaCode(`UAVBCQRSDE Confirmed. ${rest}`), 'UAVBCQRSDE');
  for (const bad of ['', '0706220959', 'UA12BC34D', 'UA12BC34DEF', 'UA12-C34DE', rest, 'I have already paid']) assert.equal(findMpesaCode(bad), null, bad);
});
