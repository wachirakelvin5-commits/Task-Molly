import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestToForm } from '../src/lib/editRequest';
import { composeDescription, journeyFields } from '../src/lib/requestJourney';
import { buildConciergeRequest } from '../src/lib/conciergeRequest';

const TODAY = '2026-12-29';
const base = {
  serviceId: 'cook_meal', serviceType: 'Cook', clientName: 'Alice', location: 'Kilimani, Nairobi', neighborhood: 'Kilimani',
  scheduledDate: '2027-01-02', scheduledTimeSlot: '2:30 PM', description: 'Dinner for guests',
};

test('a request opens in the form as it was filled in', () => {
  const gps = { lat: -1.29, lng: 36.78, accuracy: 20 };
  const form = requestToForm(base, { address: 'Block A, Yaya Centre, Argwings Kodhek Rd, Nairobi', gps }, TODAY);
  assert.equal(form.service.id, 'cook_meal');
  assert.equal(form.unitOrApartment, 'Block A');
  assert.equal(form.location.fullAddress, 'Yaya Centre, Argwings Kodhek Rd, Nairobi');
  assert.deepEqual(form.location.gps, gps);
  assert.deepEqual([form.scheduledDate, form.time, form.meridiem], ['2027-01-02', '2:30', 'PM']);
  assert.equal(form.premiumMonths, null);
});

test('choices, notes and the premium line go back to their own steps, and compose to the same text', () => {
  const preferences = { protein: ['Chicken', 'Fish'], carbs: ['Ugali'] };
  for (const [words, notes, premiumMonths] of [['Dinner\n\nfor guests', 'No onions', 6], ['', 'No onions', null], ['Lunch', '', 1]] as const) {
    const parts = { serviceId: 'cook_meal', description: words, preferences, notes, premiumMonths, startLabel: 'Sat 2 Jan' };
    const description = composeDescription(parts);
    const form = requestToForm({ ...base, description, ...journeyFields('cook_meal', preferences, premiumMonths) }, null, TODAY);
    assert.deepEqual([form.description, form.notes, form.preferences, form.premiumMonths], [words, notes, preferences, premiumMonths]);
    assert.equal(composeDescription({ ...parts, description: form.description, notes: form.notes }), description);
  }
});

test('a past date moves to today, and an old time window is left for the client to type', () => {
  const form = requestToForm({ ...base, scheduledDate: '2026-12-01', scheduledTimeSlot: 'Morning (08:30 AM - 11:30 AM)' }, null, TODAY);
  assert.deepEqual([form.scheduledDate, form.time, form.meridiem], [TODAY, '', null]);
});

test('custom and concierge requests still open', () => {
  const custom = requestToForm({ ...base, serviceId: 'other', serviceType: 'Pool cleaning' }, null, TODAY);
  assert.deepEqual([custom.service.id, custom.customTitle], ['other', 'Pool cleaning']);
  const concierge = requestToForm(buildConciergeRequest('Weekly shopping'), null, TODAY);
  assert.equal(concierge.location.fullAddress, '');
  assert.match(concierge.description, /Weekly shopping/);
});
