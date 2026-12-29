import { test } from 'node:test';
import assert from 'node:assert/strict';
import { locationLink, locationMessage, nextPhotoSlot } from '../src/lib/chatAttachments';

test('a shared location becomes a map link, and nothing else does', () => {
  const link = 'https://www.google.com/maps/dir/?api=1&destination=-1.2921,36.7856';
  assert.equal(locationLink(locationMessage({ lat: -1.2921, lng: 36.7856, accuracy: 10 })), link);
  for (const text of ['Hello', link, 'My location: https://evil.example/?destination=1,2', `My location: ${link}&x=1`, `My location: ${link} now`, 'My location: javascript:alert(1)']) {
    assert.equal(locationLink(text), null, text);
  }
});

test('photos are numbered 1 to 20', () => {
  assert.equal(nextPhotoSlot([]), '1');
  assert.equal(nextPhotoSlot([{}, { photo: '4' }, { photo: '2' }]), '5');
  assert.equal(nextPhotoSlot([{ photo: '20' }]), null);
});
