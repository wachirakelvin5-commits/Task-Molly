import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { addressAt, addressFromPhoton, getDevicePosition, LocationError, searchUrl } from '../src/lib/deviceLocation';
import { directionsUrl, toGpsPoint } from '../src/lib/gpsPoint';
import { publicArea } from '../src/lib/requestContact';

const thika = { name: 'Zuri Shop', street: 'Kenyatta Highway', city: 'Thika', county: 'Kiambu County', countrycode: 'KE' };
const kilimani = { name: 'Rose Court', street: 'Wood Avenue', district: 'Kilimani', city: 'Nairobi', county: 'Nairobi County', countrycode: 'KE' };

const realFetch = globalThis.fetch;
const realNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
afterEach(() => {
  globalThis.fetch = realFetch;
  if (realNavigator) Object.defineProperty(globalThis, 'navigator', realNavigator);
});
const reply = (body: unknown, status = 200) => {
  globalThis.fetch = async () => new Response(JSON.stringify(body), { status });
};
const gps = (getCurrentPosition: (...args: any[]) => void) =>
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: { getCurrentPosition } } });
const problem = (name: string) => (e: unknown) => e instanceof LocationError && e.problem === name;

describe('addresses from the lookup', () => {
  test('use the real town, not always Nairobi', () => {
    assert.equal(addressFromPhoton(thika)?.fullAddress, 'Zuri Shop, Kenyatta Highway, Thika, Kiambu');
    assert.equal(addressFromPhoton(kilimani)?.fullAddress, 'Rose Court, Wood Avenue, Kilimani, Nairobi');
  });

  test('GPS names the road, not whichever shop is nearest', () => {
    const shop = { name: 'Cake City', osm_key: 'shop', street: 'TRM Drive', district: 'Roysambu division', city: 'Nairobi', countrycode: 'KE' };
    assert.equal(addressFromPhoton(shop, 'road')?.fullAddress, 'TRM Drive, Roysambu, Nairobi');
    assert.equal(addressFromPhoton({ ...shop, street: undefined }, 'road')?.fullAddress, 'Roysambu, Nairobi');
    assert.equal(addressFromPhoton({ name: 'TRM Drive', osm_key: 'highway', city: 'Nairobi' }, 'road')?.fullAddress, 'TRM Drive, Nairobi');
  });

  test('providers only see the area, never the street or building', () => {
    for (const [props, area] of [[thika, 'Thika'], [kilimani, 'Kilimani, Nairobi']] as const) {
      const a = addressFromPhoton(props)!;
      assert.equal(publicArea(a.fullAddress, a.neighborhood).location, area);
    }
    assert.equal(addressFromPhoton({ name: 'Rose Court', street: 'Wood Avenue' })?.neighborhood, '');
  });

  test('a rough position gives the area only', async () => {
    reply({ features: [{ properties: kilimani }] });
    assert.equal((await addressAt({ lat: -1.29, lon: 36.78, accuracy: 2000 })).fullAddress, 'Kilimani, Nairobi');
    assert.match((await addressAt({ lat: -1.29, lon: 36.78, accuracy: 15 })).fullAddress, /^Wood Avenue, Kilimani/);
  });

  test('no made-up address when the lookup fails', async () => {
    const at = { lat: -1.29, lon: 36.78, accuracy: 15 };
    reply({ features: [] });
    await assert.rejects(addressAt(at), problem('no-address'));
    reply({}, 503);
    await assert.rejects(addressAt(at), problem('no-address'));
    reply({ features: [{ properties: { city: 'Arusha', countrycode: 'TZ' } }] });
    await assert.rejects(addressAt(at), problem('outside-kenya'));
  });
});

describe('device position', () => {
  test('asks for exact GPS first, then falls back to the quick fix', async () => {
    const asked: boolean[] = [];
    gps((ok, fail, options) => {
      asked.push(options.enableHighAccuracy);
      if (options.enableHighAccuracy) fail({ code: 3 });
      else ok({ coords: { latitude: -1.2, longitude: 36.8, accuracy: 900 } });
    });
    assert.deepEqual(await getDevicePosition(), { lat: -1.2, lon: 36.8, accuracy: 900 });
    assert.deepEqual(asked, [true, false]);
  });

  test('says when location is blocked, without asking twice', async () => {
    let calls = 0;
    gps((_ok, fail) => { calls++; fail({ code: 1 }); });
    await assert.rejects(getDevicePosition(), problem('blocked'));
    assert.equal(calls, 1);
  });
});

test('only an exact point in Kenya is kept, with a plain directions link', () => {
  const point = toGpsPoint({ lat: -1.21854312, lon: 36.88818691, accuracy: 11.2 });
  assert.deepEqual(point, { lat: -1.21854, lng: 36.88819, accuracy: 12 });
  assert.equal(directionsUrl(point!), 'https://www.google.com/maps/dir/?api=1&destination=-1.21854,36.88819');
  assert.equal(toGpsPoint({ lat: -1.2, lon: 36.8, accuracy: 900 }), null);
  assert.equal(toGpsPoint({ lat: 51.5, lon: -0.1, accuracy: 10 }), null);
});

test('search is ranked from the client, and from Nairobi when unknown', () => {
  assert.match(searchUrl('Moi Road', { lat: -0.30312, lon: 36.08012 }), /q=Moi%20Road&lat=-0\.30&lon=36\.08&bbox=/);
  assert.match(searchUrl('Moi Road', null), /lat=-1\.29&lon=36\.82/);
});
