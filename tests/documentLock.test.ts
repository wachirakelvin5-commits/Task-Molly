import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WrongPassphraseError, createLock, lockData, openLock, unlockData } from '../src/lib/documentLock';

const PASS = 'maji safi kila siku';
const docs = { idDocument: { idNumber: '12345678', dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(400_000) }, note: 'Wanjirũ' };

test('the right passphrase opens what was locked, on a later visit too', async () => {
  const { settings, lock } = await createLock(PASS);
  const locked = await lockData(lock, 'bob_plumber', docs);
  const later = await openLock(PASS, JSON.parse(JSON.stringify(settings)));
  assert.deepEqual(await unlockData(later, 'bob_plumber', locked), docs);
  // Nothing readable is left, and it still fits where the originals were.
  assert.equal(Buffer.from(locked.data).includes('12345678'), false);
  assert.ok(locked.data.length < JSON.stringify(docs).length + 100);
  assert.equal(JSON.stringify(settings).includes(PASS), false);
});

test('a wrong or too short passphrase is refused', async () => {
  const { settings } = await createLock(PASS);
  await assert.rejects(openLock('maji safi kila sikU', settings), WrongPassphraseError);
  await assert.rejects(createLock('short'), /at least 12/);
});

test('a changed copy, or one moved to another record, does not open', async () => {
  const { lock } = await createLock(PASS);
  const locked = await lockData(lock, 'bob_plumber', docs);
  await assert.rejects(unlockData(lock, 'carol_plumber', locked));
  const data = new Uint8Array(locked.data);
  data[10] ^= 1;
  await assert.rejects(unlockData(lock, 'bob_plumber', { ...locked, data }));
});
