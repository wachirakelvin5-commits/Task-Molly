import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { getServiceCategory } from '../src/lib/requestModel';
import { getCatalogServiceCategory, REQUEST_SERVICES } from '../src/data/serviceCatalog';
import {
  formatFitting,
  isHandover,
  isTailoring,
  isValidFittingAt,
  isValidReadyBy,
  tailoringSummary,
} from '../src/lib/tailoring';

describe('tailoring category', () => {
  test('the catalogue service goes to tailors', () => {
    const service = REQUEST_SERVICES.find((s) => s.id === 'tailoring_alterations');
    assert.ok(service, 'Tailoring & Alterations is on the request list');
    assert.equal(getCatalogServiceCategory(service!), 'Tailoring & Alterations');
    assert.ok(service!.notepad, 'garments are listed on a notepad');
  });

  test('typed tasks about clothes alterations are filed under tailoring', () => {
    for (const name of ['Tailor', 'Trouser alterations', 'Hem my dress', 'Hemming curtains', 'Replace a zip', 'Sewing a button', 'Stitch a torn shirt', 'Seamstress needed']) {
      assert.equal(getServiceCategory(name), 'Tailoring & Alterations', name);
    }
  });

  test('other services are not pulled into tailoring', () => {
    assert.equal(getServiceCategory('Laundry & Ironing'), 'Cleaning & Domestic');
    assert.equal(getServiceCategory('Them plumbing leak'), 'Plumbing & Water');
    assert.equal(getServiceCategory('Home cleaning'), 'Cleaning & Domestic');
  });

  test('isTailoring looks at the saved category', () => {
    assert.equal(isTailoring({ serviceCategory: 'Tailoring & Alterations' }), true);
    assert.equal(isTailoring({ serviceCategory: 'Repairs & Fundi' }), false);
    assert.equal(isTailoring({}), false);
  });
});

describe('tailoring fields', () => {
  test('handover choices', () => {
    assert.equal(isHandover('drop_off'), true);
    assert.equal(isHandover('collect'), true);
    assert.equal(isHandover('home_visit'), true);
    assert.equal(isHandover('courier'), false);
    assert.equal(isHandover(undefined), false);
  });

  test('ready-by must be a real date, today or later', () => {
    assert.equal(isValidReadyBy('2026-12-05', '2026-11-29'), true);
    assert.equal(isValidReadyBy('2026-11-29', '2026-11-29'), true);
    assert.equal(isValidReadyBy('2026-11-28', '2026-11-29'), false);
    assert.equal(isValidReadyBy('next week', '2026-11-29'), false);
    assert.equal(isValidReadyBy('', '2026-11-29'), false);
  });

  test('fitting time is a date and time from the date-time box', () => {
    assert.equal(isValidFittingAt('2026-12-03T14:30'), true);
    assert.equal(isValidFittingAt('2026-12-03'), false);
    assert.equal(isValidFittingAt('2026-12-03T14:30:00'), false);
    assert.equal(isValidFittingAt('tomorrow'), false);
  });

  test('card summary lists handover, ready-by and fitting', () => {
    const lines = tailoringSummary({ handover: 'collect', readyBy: '2026-12-05', fittingAt: '2026-12-03T14:30' });
    assert.equal(lines.length, 3);
    assert.equal(lines[0], 'Tailor collects and returns');
    assert.match(lines[1], /^Ready by /);
    assert.equal(lines[2], `Fitting ${formatFitting('2026-12-03T14:30')}`);
    assert.deepEqual(tailoringSummary({}), []);
  });
});
