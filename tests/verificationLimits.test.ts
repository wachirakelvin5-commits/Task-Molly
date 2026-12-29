import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_DATA_URL_CHARS, maxFileKb, uploadProblem } from '../src/lib/verificationLimits';

const url = (type: string, chars: number) => `data:${type};base64,` + 'A'.repeat(chars);

test('photos and PDFs within the limits are fine', () => {
  assert.equal(uploadProblem('selfie', url('image/jpeg', 1000)), null);
  assert.equal(uploadProblem('idDocument', url('application/pdf', 300000)), null);
  assert.equal(uploadProblem('credential', url('image/png', 1000)), null);
});

test('other file types are refused', () => {
  assert.match(uploadProblem('idDocument', url('application/x-msdownload', 10))!, /PDF/);
  assert.match(uploadProblem('credential', url('text/html', 10))!, /PDF/);
  assert.ok(uploadProblem('idDocument', 'not a data url'));
  assert.match(uploadProblem('selfie', url('application/pdf', 10))!, /photo/);
});

test('files over the limit are refused with the size to aim for', () => {
  const tooBig = MAX_DATA_URL_CHARS.idDocument;
  assert.match(uploadProblem('idDocument', url('application/pdf', tooBig))!, new RegExp(`${maxFileKb('idDocument')} KB`));
  assert.match(uploadProblem('selfie', url('image/jpeg', MAX_DATA_URL_CHARS.selfie))!, /too large/);
});

test('the three files fit in one 1 MiB record', () => {
  const total = MAX_DATA_URL_CHARS.selfie + MAX_DATA_URL_CHARS.idDocument + MAX_DATA_URL_CHARS.credential;
  assert.ok(total < 1_048_576 - 20_000);
});
