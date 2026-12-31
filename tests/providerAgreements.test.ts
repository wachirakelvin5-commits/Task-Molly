import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PROVIDER_AGREEMENTS, agreementUrl } from '../src/data/providerAgreements';

test('every provider agreement has its PDF in public/', () => {
  assert.equal(PROVIDER_AGREEMENTS.length, 3);
  for (const a of PROVIDER_AGREEMENTS) {
    const path = new URL(`../public/${a.file}`, import.meta.url);
    assert.ok(existsSync(path), `missing ${a.file}`);
    assert.equal(readFileSync(path).subarray(0, 5).toString(), '%PDF-', `${a.file} is not a PDF`);
  }
});

test('agreement links sit under the site base path', () => {
  const a = PROVIDER_AGREEMENTS[0];
  assert.equal(agreementUrl(a, '/'), `/${a.file}`);
  assert.equal(agreementUrl(a, '/app'), `/app/${a.file}`);
  assert.equal(agreementUrl(a, '/app/'), `/app/${a.file}`);
});
