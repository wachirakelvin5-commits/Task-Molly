/** Unit tests for keeping clients' contact details off the public request (no emulator needed). */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTACT_FIELDS, exposesContact, mayReadContact, publicArea, splitContact } from '../src/lib/requestContact';
import { areaCode } from '../src/lib/taskRef';

const ADDRESSES: [address: string, neighborhood: string, location: string][] = [
  ['Apt 4B, Yaya Centre, Argwings Kodhek Rd, Kilimani, Nairobi', 'Kilimani', 'Kilimani, Nairobi'],
  ['House 12, Elgeyo Marakwet Road, Kilimani', 'Nairobi Area', 'Kilimani, Nairobi'],
  ['Sarit Centre, Karuna Rd, Westlands, Nairobi', 'Westlands', 'Westlands, Nairobi'],
  ['Plot 7, Mombasa Road', 'Nairobi Area', 'Mombasa Road, Nairobi'],
  ['B12, Central Business District, Nairobi', 'CBD', 'CBD, Nairobi'],
  ['Syokimau, Mombasa Rd, Nairobi', 'Syokimau', 'Syokimau, Nairobi'],
  ['Flat 3, Nyali, Mombasa', 'Nairobi Area', 'Nyali, Mombasa'],
  ['Gate 5, Ruiru', '', 'Ruiru, Kiambu'],
  ['Thika', '', 'Thika'],
  ['Current Location, Nairobi, Kenya', 'Nairobi', 'Nairobi'],
  ['Blue gate next to the church', 'Nairobi Area', 'Area not given'],
  ['Unit 9, Sarit', 'Nairobi Area', 'Nairobi'],
  ['Peponi Road 14, Nairobi', 'Peponi Road 14', 'Nairobi'],
];

const form = (extra = {}) => ({
  serviceType: 'Plumbing & Water Repairs', description: 'Leak', clientName: 'Alice', clientPhone: '0712 345 678',
  location: 'Apt 4B, Yaya Centre, Argwings Kodhek Rd, Kilimani, Nairobi', neighborhood: 'Kilimani',
  specificAddress: 'Yaya Centre', unitOrApartment: 'Apt 4B', budget: 3000, ...extra,
});

describe('the public area of an address', () => {
  test('names the estate and town, never the building, number or unit', () => {
    for (const [address, neighborhood, location] of ADDRESSES) {
      assert.equal(publicArea(address, neighborhood).location, location, address);
    }
  });

  test('gives the same task reference as the full address', () => {
    for (const [address, neighborhood] of ADDRESSES) {
      assert.equal(areaCode(publicArea(address, neighborhood).location), areaCode(address), address);
    }
  });
});

describe('splitting a request', () => {
  test('nothing private is left on the request', () => {
    const { contact, publicFields } = splitContact(form());
    for (const field of CONTACT_FIELDS) assert.equal(field in publicFields, false, field);
    const everything = JSON.stringify(publicFields);
    for (const secret of ['0712', 'Apt 4B', 'Yaya', 'Argwings']) assert.equal(everything.includes(secret), false, secret);
    assert.deepEqual(contact, { clientPhone: '0712 345 678', address: 'Apt 4B, Yaya Centre, Argwings Kodhek Rd, Kilimani, Nairobi' });
  });

  test('the GPS point is kept private too, and only when it is valid', () => {
    const gps = { lat: -1.21854, lng: 36.88819, accuracy: 12 };
    const { contact, publicFields } = splitContact(form({ gps }));
    assert.deepEqual(contact?.gps, gps);
    assert.equal(JSON.stringify(publicFields).includes('36.88'), false);
    assert.equal('gps' in splitContact(form({ gps: { lat: 'x' } })).contact!, false);
  });

  test('the rest of the request is untouched', () => {
    const { publicFields } = splitContact(form());
    assert.equal(publicFields.serviceType, 'Plumbing & Water Repairs');
    assert.equal(publicFields.budget, 3000);
    assert.equal(publicFields.clientName, 'Alice');
  });

  test('a unit or place missing from the address is added to it', () => {
    assert.equal(splitContact(form({ location: 'Kilimani, Nairobi', specificAddress: '', unitOrApartment: 'Apt 9' })).contact?.address, 'Apt 9, Kilimani, Nairobi');
  });

  test('long values fit the rules', () => {
    const { contact } = splitContact(form({ clientPhone: '1'.repeat(99), location: 'x'.repeat(500) }));
    assert.equal(contact?.clientPhone?.length, 40);
    assert.equal(contact?.address?.length, 300);
  });

  test('concierge requests have nothing private yet', () => {
    const { contact, publicFields } = splitContact({ serviceType: 'x', location: 'To be confirmed', neighborhood: 'Nairobi' });
    assert.equal(contact, null);
    assert.equal(publicFields.location, 'To be confirmed');
  });
});

describe('finding requests that still expose details', () => {
  test('old requests do; split ones never do, so moving them twice changes nothing', () => {
    assert.equal(exposesContact(form()), true);
    assert.equal(exposesContact({ location: 'Flat 2, Westlands, Nairobi' }), true);
    for (const [location, neighborhood] of ADDRESSES) {
      const { publicFields } = splitContact(form({ location, neighborhood }));
      assert.equal(exposesContact(publicFields), false, location);
      assert.equal(splitContact(publicFields).contact, null, location);
    }
    assert.equal(exposesContact({ location: 'To be confirmed', neighborhood: 'Nairobi' }), false);
  });
});

describe('who is shown the contact details', () => {
  const at = (status: string) => ({ clientId: 'alice', providerId: 'bob', status });
  test('the client while the request is open, and the provider only once confirmed', () => {
    assert.equal(mayReadContact({ clientId: 'alice', status: 'pending' }, 'alice'), true);
    assert.equal(mayReadContact({ clientId: 'alice', status: 'pending' }, 'bob'), false);
    for (const status of ['pending', 'accepted', 'completed', 'cancelled']) assert.equal(mayReadContact(at(status), 'bob'), false, status);
    for (const status of ['assigned', 'in-progress', 'awaiting-confirmation']) assert.equal(mayReadContact(at(status), 'bob'), true, status);
    assert.equal(mayReadContact(at('assigned'), 'dave'), false);
  });
});
