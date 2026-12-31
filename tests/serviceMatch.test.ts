import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROVIDER_LIST_SERVICES, getCatalogServiceCategory } from '../src/data/serviceCatalog';
import { buildConciergeRequest } from '../src/lib/conciergeRequest';
import { activeServiceIds, isForServices } from '../src/lib/serviceMatch';
import { categoryCoverage, checkProvider } from '../src/lib/taskCheck';

test('every service reaches only providers who activated that service', () => {
  for (const asked of PROVIDER_LIST_SERVICES) {
    const request = { serviceType: asked.name, serviceCategory: getCatalogServiceCategory(asked) };
    const reached = PROVIDER_LIST_SERVICES.filter((s) => isForServices(request, [s.id])).map((s) => s.id);
    assert.deepEqual(reached, [asked.id]);
    assert.equal(isForServices(request, []), false);
  }
});

test('"Other" and concierge requests still reach someone', () => {
  const other = { serviceId: 'other', serviceType: 'Wash my car', serviceCategory: 'Cleaning & Domestic' };
  assert.equal(isForServices(other, ['indoor_cleaning']), true);
  assert.equal(isForServices(other, ['carpenter']), false);
  assert.equal(isForServices(other, []), false);
  assert.equal(isForServices(buildConciergeRequest('hi'), ['errand_runner']), true);
  assert.equal(isForServices(buildConciergeRequest('hi'), ['driver']), false);
});

test('only approved services with their group saved are active', () => {
  assert.deepEqual(activeServiceIds({
    indoor_cleaning: { status: 'verified' }, elder_care: { status: 'pending' }, dog_walking: { status: 'rejected' }, carpenter: { status: 'verified' },
  }, ['Cleaning & Domestic']), ['indoor_cleaning']);
});

test('the task checker follows the same rule and shows tasks nobody offers', () => {
  const now = Date.now();
  const task = (id: string, serviceType: string) => ({ id, status: 'pending', serviceType, serviceCategory: 'Cleaning & Domestic', clientId: 'a', postedAt: new Date(now) });
  const requests = [task('1', 'Indoor Cleaning'), task('2', 'Elder Care')];
  const bob = checkProvider({ uid: 'bob', services: ['Cleaning & Domestic'] }, [{ serviceId: 'indoor_cleaning', serviceName: 'Indoor Cleaning', status: 'verified' }], requests, now);
  assert.equal(bob.visible, 1);
  assert.deepEqual(categoryCoverage([bob], requests, now)[0], { category: 'Cleaning & Domestic', open: 2, providers: 1, unseen: 1 });
});

test('requests saved under the old grocery name still reach the same providers', () => {
  const old = { serviceType: 'Grocery Shopping', serviceCategory: 'Outdoor & Relocation' };
  assert.equal(isForServices(old, ['grocery_shopping']), true);
  assert.equal(isForServices(old, ['driver']), false);
});
