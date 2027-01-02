/**
 * Security rules tests for the service request lifecycle.
 * Run with: npm run test:rules  (starts the Firestore emulator; needs Java)
 */
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { MAX_SERVICES } from '../src/lib/buildRequest';
import { buildRandomComment, buildRandomPost, generateRandomId } from '../src/lib/randomPosts';
import { buildForumVideo } from '../src/lib/forumVideo';
import { buildConciergeRequest } from '../src/lib/conciergeRequest';
import { REQUEST_SERVICES, getCatalogServiceCategory } from '../src/data/serviceCatalog';
import { SERVICE_CATEGORIES, getServiceCategory } from '../src/lib/requestModel';
import { journeyFields } from '../src/lib/requestJourney';
import { noShowComplaint } from '../src/lib/noShow';
import { CONTACT_FIELDS, splitContact } from '../src/lib/requestContact';

let env: RulesTestEnvironment;
const REQ = 'serviceRequests/req1';

const db = (uid?: string) =>
  uid ? env.authenticatedContext(uid).firestore() : env.unauthenticatedContext().firestore();

const newRequest = (clientId = 'alice', overrides: Record<string, any> = {}) => ({
  clientId,
  serviceType: 'Blocked Drain & Toilet Unclogging',
  serviceCategory: 'Plumbing & Water',
  description: 'Kitchen sink is blocked',
  location: 'Kilimani, Nairobi',
  status: 'pending',
  createdAt: serverTimestamp(),
  postedAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...overrides,
});

const stamp = (fields: Record<string, any>) => ({ ...fields, updatedAt: serverTimestamp() });

/** The provider takes the request. The app sends no price; older versions still send one. */
const accept = (uid: string, price: any = deleteField()) =>
  updateDoc(doc(db(uid), REQ), stamp({
    status: 'accepted', providerId: uid, providerName: uid, acceptedAt: serverTimestamp(),
    clientPrice: price, providerPrice: deleteField(),
  }));

/** Seeds REQ directly (bypassing rules) in the given state. */
async function seed(fields: Record<string, any>) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), REQ), {
      ...newRequest(),
      createdAt: Timestamp.now(),
      postedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      ...fields,
    });
  });
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-taskmolly',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    await setDoc(doc(fs, 'users/alice'), { uid: 'alice', email: 'a@x.com', role: 'client' });
    await setDoc(doc(fs, 'users/eve'), { uid: 'eve', email: 'e@x.com', role: 'client' });
    await setDoc(doc(fs, 'users/bob'), { uid: 'bob', email: 'b@x.com', role: 'tasker', services: ['Plumbing & Water'] });
    await setDoc(doc(fs, 'users/dave'), { uid: 'dave', email: 'd@x.com', role: 'tasker', services: ['Plumbing & Water', 'Repairs & Fundi'] });
    await setDoc(doc(fs, 'users/carol'), { uid: 'carol', email: 'c@x.com', role: 'tasker', services: ['Cleaning & Domestic'] });
  });
});

describe('re-editing an open request (createServiceRequest with `replaces`)', () => {
  const replace = (uid: string) => {
    const fs = db(uid);
    const batch = writeBatch(fs);
    batch.set(doc(fs, 'serviceRequests/req2'), newRequest(uid, { description: 'Bathroom too', taskNumber: 12, rejectedProviderIds: ['dave'] }));
    batch.set(doc(fs, 'serviceRequests/req2/private/contact'), { address: 'Apt 4B, Kilimani, Nairobi' });
    batch.delete(doc(fs, REQ));
    return batch.commit();
  };

  test('the client can swap their open request for the edited copy, also after it expired', async () => {
    await seed({ taskNumber: 12, postedAt: Timestamp.fromMillis(Date.now() - 5 * 3600 * 1000) });
    await assertSucceeds(replace('alice'));
  });

  test("the whole edit is refused once a provider has accepted, or on someone else's request", async () => {
    await seed({ status: 'accepted', providerId: 'bob' });
    await assertFails(replace('alice'));
    assert.equal((await getDoc(doc(db('alice'), REQ))).exists(), true);
    await seed({});
    await assertFails(replace('eve'));
  });
});

describe('creating requests', () => {
  test('a signed-in client can create their own pending request', async () => {
    await assertSucceeds(setDoc(doc(db('alice'), REQ), newRequest()));
  });

  test('cannot create while signed out', async () => {
    await assertFails(setDoc(doc(db(), REQ), newRequest()));
  });

  test('cannot create on behalf of someone else', async () => {
    await assertFails(setDoc(doc(db('eve'), REQ), newRequest('alice')));
  });

  test('cannot skip ahead to a later status or pre-assign a provider', async () => {
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { status: 'assigned' })));
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { providerId: 'bob' })));
  });

  test('requires a known service category', async () => {
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { serviceCategory: 'Hairdressing' })));
  });

  test('cannot backdate timestamps', async () => {
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { createdAt: Timestamp.fromDate(new Date('2020-01-01')) })));
  });
  // The task-molly concierge placard (/premium): the same record the app builds.
  test('a signed-in client can log a task-molly concierge request', async () => {
    const concierge = { ...buildConciergeRequest('Weekly house help, Saturdays'), clientId: 'alice', budget: 0,
      status: 'pending', createdAt: serverTimestamp(), postedAt: serverTimestamp(), updatedAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(db('alice'), REQ), concierge));
    await assertFails(setDoc(doc(db(), 'serviceRequests/req2'), concierge));
  });

  // The request journey: tailored choices and the premium plan length (src/lib/requestJourney.ts).
  test('a request can carry tailored choices and a premium plan length', async () => {
    const fields = journeyFields('cook_meal', { protein: ['Chicken', 'Fish'], carbs: ['Ugali'] }, 3);
    await assertSucceeds(setDoc(doc(db('alice'), REQ), newRequest('alice', fields)));
  });

  test('premium length must be 1, 3, 6 or 12 months, and choices stay small', async () => {
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { durationMonths: 24 })));
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { durationMonths: '3' })));
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { requestKind: 'vip' })));
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { preferences: 'chicken' })));
    const tooMany = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`g${i}`, ['x']]));
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { preferences: tooMany })));
  });
});

describe("the client's phone number and exact address", () => {
  const CONTACT = `${REQ}/private/contact`;
  const CONTACT_DATA = { clientPhone: '0712 345 678', address: 'Apt 4B, Argwings Kodhek Rd, Kilimani, Nairobi' };
  const admin = () => env.authenticatedContext('adm', { email: 'taskmolly254@gmail.com', email_verified: true }).firestore();
  const seedContact = (fields: Record<string, any>) => seed(fields).then(() =>
    env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), CONTACT), CONTACT_DATA)));
  /** Posts a request the way createServiceRequest does: both records in one batch. */
  const post = (uid: string, request = newRequest(), contact: Record<string, any> = CONTACT_DATA) => {
    const fs = db(uid); // One connection: a batch can't mix them.
    const batch = writeBatch(fs);
    batch.set(doc(fs, REQ), request);
    batch.set(doc(fs, CONTACT), contact);
    return batch.commit();
  };

  test('the client saves them with the request, in what the app really builds', async () => {
    const { contact, publicFields } = splitContact(newRequest('alice', {
      clientPhone: '0712 345 678', location: 'Apt 4B, Kilimani, Nairobi', neighborhood: 'Kilimani', specificAddress: 'Kilimani', unitOrApartment: 'Apt 4B',
    }));
    await assertSucceeds(post('alice', publicFields as any, contact!));
  });

  test('"Build Your Own Requests" posts the most services it allows in one save, or none of them', async () => {
    const postMany = (last: Record<string, any> = {}) => {
      const fs = db('alice');
      const batch = writeBatch(fs);
      for (let i = 0; i < MAX_SERVICES; i++) {
        batch.set(doc(fs, `serviceRequests/many${i}`), newRequest('alice', i === MAX_SERVICES - 1 ? last : {}));
        batch.set(doc(fs, `serviceRequests/many${i}/private/contact`), CONTACT_DATA);
      }
      return batch.commit();
    };
    await assertFails(postMany({ clientId: 'bob' }));
    await env.withSecurityRulesDisabled(async (ctx) => assert.equal((await getDoc(doc(ctx.firestore(), 'serviceRequests/many0'))).exists(), false));
    await assertSucceeds(postMany());
  });

  test('a GPS point is accepted in the private record, in the exact shape only', async () => {
    const gps = { lat: -1.21854, lng: 36.88819, accuracy: 12 };
    const { contact, publicFields } = splitContact(newRequest('alice', { clientPhone: '0712 345 678', location: 'TRM Drive, Roysambu, Nairobi', gps }));
    assert.deepEqual(contact?.gps, gps);
    await assertSucceeds(post('alice', publicFields as any, contact!));
    await env.clearFirestore();
    for (const bad of ['x', {}, { lat: -1.2, lng: 36.8 }, { ...gps, lat: 51 }, { ...gps, accuracy: 900 }, { ...gps, note: 'x' }]) {
      await assertFails(post('alice', newRequest(), { ...CONTACT_DATA, gps: bad }));
    }
  });

  test('a new request cannot carry them where every provider can read', async () => {
    for (const field of CONTACT_FIELDS) {
      await assertFails(setDoc(doc(db('alice'), REQ), newRequest('alice', { [field]: 'x' })));
    }
  });

  test('providers cannot read them while the request is open, or after only offering to do it', async () => {
    await seedContact({});
    await assertSucceeds(getDoc(doc(db('bob'), REQ)));
    await assertFails(getDoc(doc(db('bob'), CONTACT)));
    await seedContact({ status: 'accepted', providerId: 'bob', providerName: 'bob' });
    await assertFails(getDoc(doc(db('bob'), CONTACT)));
  });

  test('the provider the client confirmed can, until the job is signed off; other providers never', async () => {
    for (const status of ['assigned', 'in-progress', 'awaiting-confirmation']) {
      await seedContact({ status, providerId: 'bob', providerName: 'bob' });
      await assertSucceeds(getDoc(doc(db('bob'), CONTACT)));
      await assertFails(getDoc(doc(db('dave'), CONTACT)));
    }
    for (const status of ['completed', 'cancelled']) {
      await seedContact({ status, providerId: 'bob', providerName: 'bob' });
      await assertFails(getDoc(doc(db('bob'), CONTACT)));
    }
  });

  test('a provider the client turned down cannot', async () => {
    await seedContact({ status: 'pending', rejectedProviderIds: ['bob'] });
    await assertFails(getDoc(doc(db('bob'), CONTACT)));
  });

  test('the client and admins can always read them; other people and signed-out visitors cannot', async () => {
    await seedContact({});
    await assertSucceeds(getDoc(doc(db('alice'), CONTACT)));
    await assertSucceeds(getDoc(doc(admin(), CONTACT)));
    await assertFails(getDoc(doc(db('eve'), CONTACT)));
    await assertFails(getDoc(doc(db(), CONTACT)));
  });

  test('nobody can list them', async () => {
    await seedContact({});
    await assertFails(getDocs(collection(db('bob'), `${REQ}/private`)));
    await assertFails(getDocs(collection(db('alice'), `${REQ}/private`)));
  });

  test('only the client can add them, in the exact shape, and only admins can change them', async () => {
    await seed({});
    await assertFails(setDoc(doc(db('bob'), CONTACT), CONTACT_DATA));
    await assertFails(setDoc(doc(db('eve'), CONTACT), CONTACT_DATA));
    await assertFails(setDoc(doc(db('alice'), CONTACT), { ...CONTACT_DATA, note: 'x' }));
    await assertFails(setDoc(doc(db('alice'), CONTACT), { address: 'x'.repeat(301) }));
    await assertFails(setDoc(doc(db('alice'), `${REQ}/private/other`), CONTACT_DATA));
    await assertSucceeds(setDoc(doc(db('alice'), CONTACT), CONTACT_DATA));
    await assertFails(updateDoc(doc(db('alice'), CONTACT), { address: 'y' }));
    await assertFails(deleteDoc(doc(db('alice'), CONTACT)));
  });

  test('the client can add or correct their phone number until the job is over, and nothing else', async () => {
    const fix = (uid: string, data: Record<string, any>) => setDoc(doc(db(uid), CONTACT), data, { merge: true });
    for (const status of ['pending', 'assigned', 'in-progress', 'awaiting-confirmation']) {
      await seedContact({ status, ...(status === 'pending' ? {} : { providerId: 'bob', providerName: 'bob' }) });
      await assertSucceeds(fix('alice', { clientPhone: '0799 000 111' }));
      await assertFails(fix('alice', { address: 'Somewhere else' }));
      await assertFails(fix('eve', { clientPhone: '0799 000 111' }));
      await assertFails(fix('bob', { clientPhone: '0799 000 111' }));
      await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), CONTACT)));
      await assertSucceeds(fix('alice', { clientPhone: '0799 000 111' }));
    }
    await seedContact({ status: 'completed', providerId: 'bob', providerName: 'bob' });
    await assertFails(fix('alice', { clientPhone: '0799 000 111' }));
  });

  test('an admin can move them off an older request in one batch', async () => {
    await seed({ clientPhone: '0712 345 678', specificAddress: 'Kilimani', unitOrApartment: 'Apt 4B' });
    const fs = admin();
    const batch = writeBatch(fs);
    batch.set(doc(fs, CONTACT), CONTACT_DATA);
    batch.update(doc(fs, REQ), { clientPhone: deleteField(), specificAddress: deleteField(), unitOrApartment: deleteField(), location: 'Kilimani, Nairobi' });
    await assertSucceeds(batch.commit());
  });
});

describe('reading requests', () => {
  beforeEach(() => seed({}));

  test('the client and providers can see a pending request', async () => {
    await assertSucceeds(getDoc(doc(db('alice'), REQ)));
    await assertSucceeds(getDoc(doc(db('bob'), REQ)));
  });

  test('other clients and signed-out visitors cannot', async () => {
    await assertFails(getDoc(doc(db('eve'), REQ)));
    await assertFails(getDoc(doc(db(), REQ)));
  });

  test('providers only see pending requests in a category they were approved for', async () => {
    await seed({ clientName: 'Alice Wanjiku' });
    // A brand-new provider account (no approved categories yet) sees nothing, not even the name.
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'users/newpro'), { uid: 'newpro', email: 'n@x.com', role: 'tasker' }));
    await assertFails(getDoc(doc(db('newpro'), REQ)));
    await assertFails(getDocs(query(collection(db('newpro'), 'serviceRequests'), where('status', '==', 'pending'))));
    // An approved provider in another category doesn't either.
    await assertFails(getDoc(doc(db('carol'), REQ)));
    await assertFails(getDocs(query(collection(db('carol'), 'serviceRequests'),
      where('status', '==', 'pending'), where('serviceCategory', 'in', ['Plumbing & Water']))));
    await assertSucceeds(getDocs(query(collection(db('carol'), 'serviceRequests'),
      where('status', '==', 'pending'), where('serviceCategory', 'in', ['Cleaning & Domestic']))));
    // Asking for every pending request, or for a category beyond their own, is refused.
    await assertFails(getDocs(query(collection(db('bob'), 'serviceRequests'), where('status', '==', 'pending'))));
    await assertFails(getDocs(query(collection(db('bob'), 'serviceRequests'),
      where('status', '==', 'pending'), where('serviceCategory', 'in', ['Plumbing & Water', 'Cleaning & Domestic']))));
    // A provider approved for plumbing still can.
    const snap = await assertSucceeds(getDoc(doc(db('bob'), REQ)));
    assert.equal(snap.data()?.clientName, 'Alice Wanjiku');
  });

  test('a provider sees every open request in all the categories they were approved for, and no others', async () => {
    const categoryOf = (s: (typeof REQUEST_SERVICES)[number]) => getCatalogServiceCategory(s) ?? getServiceCategory(s.name);
    await env.withSecurityRulesDisabled(async (ctx) => {
      const fs = ctx.firestore();
      for (const s of REQUEST_SERVICES) {
        await setDoc(doc(fs, 'serviceRequests', s.id), { ...newRequest(), serviceType: s.name, serviceCategory: categoryOf(s) });
      }
      await setDoc(doc(fs, 'users/allpro'), { uid: 'allpro', email: 'a@x.com', role: 'tasker', services: [...SERVICE_CATEGORIES] });
      await setDoc(doc(fs, 'users/twopro'), { uid: 'twopro', email: 't@x.com', role: 'tasker', services: ['Cleaning & Domestic', 'Tailoring & Alterations'] });
    });
    const listed = async (uid: string, categories: readonly string[]) => (await assertSucceeds(getDocs(query(
      collection(db(uid), 'serviceRequests'), where('status', '==', 'pending'), where('serviceCategory', 'in', [...categories]),
    )))).docs.map((d) => d.id).filter((id) => id !== 'req1').sort();
    assert.deepEqual(await listed('allpro', SERVICE_CATEGORIES), REQUEST_SERVICES.map((s) => s.id).sort());
    const two = ['Cleaning & Domestic', 'Tailoring & Alterations'];
    assert.deepEqual(await listed('twopro', two), REQUEST_SERVICES.filter((s) => two.includes(categoryOf(s))).map((s) => s.id).sort());
  });

  test("once accepted, only the client and that provider can see it", async () => {
    await seed({ status: 'accepted', providerId: 'bob', providerName: 'bob', acceptedAt: Timestamp.now() });
    await assertSucceeds(getDoc(doc(db('bob'), REQ)));
    await assertSucceeds(getDoc(doc(db('alice'), REQ)));
    await assertFails(getDoc(doc(db('dave'), REQ)));
  });

  test('the queries the dashboards run are allowed', async () => {
    await assertSucceeds(getDocs(query(collection(db('alice'), 'serviceRequests'), where('clientId', '==', 'alice'))));
    await assertSucceeds(getDocs(query(collection(db('bob'), 'serviceRequests'),
      where('status', '==', 'pending'), where('serviceCategory', 'in', ['Plumbing & Water']))));
    await assertSucceeds(getDocs(query(collection(db('bob'), 'serviceRequests'),
      where('providerId', '==', 'bob'), where('status', 'in', ['accepted', 'assigned']))));
  });

  test("a client cannot list someone else's requests", async () => {
    await assertFails(getDocs(query(collection(db('eve'), 'serviceRequests'), where('clientId', '==', 'alice'))));
  });
});

describe('full lifecycle', () => {
  test('request → accept → confirm → start → complete → client sign-off', async () => {
    await assertSucceeds(setDoc(doc(db('alice'), REQ), newRequest()));
    await assertSucceeds(accept('bob'));
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ status: 'assigned', confirmedAt: serverTimestamp() })));
    await assertSucceeds(updateDoc(doc(db('bob'), REQ), stamp({ status: 'in-progress', startedAt: serverTimestamp() })));
    await assertSucceeds(updateDoc(doc(db('bob'), REQ), stamp({ status: 'awaiting-confirmation', providerCompletedAt: serverTimestamp() })));
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ issueReportedAt: serverTimestamp() })));
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ status: 'completed', completedAt: serverTimestamp() })));
  });
});

describe('provider acceptance', () => {
  beforeEach(() => seed({}));

  test("a provider outside the request's category cannot accept", async () => {
    await assertFails(accept('carol'));
  });

  test('a client cannot accept a request as a provider', async () => {
    await assertFails(accept('eve'));
  });

  test('cannot accept on behalf of another provider', async () => {
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({ status: 'accepted', providerId: 'dave', providerName: 'dave', acceptedAt: serverTimestamp() })));
  });

  test('a second provider cannot take an already accepted request', async () => {
    await assertSucceeds(accept('bob'));
    await assertFails(accept('dave'));
  });

  test('cannot accept an expired request until the client reposts it', async () => {
    const fourHoursAgo = Timestamp.fromMillis(Date.now() - 4 * 60 * 60 * 1000);
    await seed({ createdAt: fourHoursAgo, postedAt: fourHoursAgo });
    await assertFails(accept('bob'));
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ postedAt: serverTimestamp() })));
    await assertSucceeds(accept('bob'));
  });

  test('the provider accepts without a price; one from an older app version must be whole shillings', async () => {
    await assertFails(accept('bob', 0));
    await assertFails(accept('bob', -500));
    await assertFails(accept('bob', 2500.5));
    await assertFails(accept('bob', 2_000_000));
    await assertFails(accept('bob', '2500'));
    await assertSucceeds(accept('bob'));
    await seed({});
    await assertSucceeds(accept('bob', 3200));
  });

  test('the provider cannot set their own payout when accepting', async () => {
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({
      status: 'accepted', providerId: 'bob', providerName: 'bob', acceptedAt: serverTimestamp(),
      clientPrice: 2500, providerPrice: 2500,
    })));
  });

  test("withdrawing clears a price from an older app version", async () => {
    await assertSucceeds(accept('bob', 2500));
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({
      status: 'pending', providerId: deleteField(), providerName: deleteField(), acceptedAt: deleteField(),
      clientPrice: 1,
    })));
    await assertSucceeds(updateDoc(doc(db('bob'), REQ), stamp({
      status: 'pending', providerId: deleteField(), providerName: deleteField(), acceptedAt: deleteField(),
      clientPrice: deleteField(), providerPrice: deleteField(),
    })));
  });

  test('the provider can withdraw before the client confirms', async () => {
    await assertSucceeds(accept('bob'));
    await assertSucceeds(updateDoc(doc(db('bob'), REQ), stamp({
      status: 'pending', providerId: deleteField(), providerName: deleteField(), acceptedAt: deleteField(),
    })));
    await assertSucceeds(accept('dave'));
  });
});

describe('accepting takes the job at once, without the client confirming', () => {
  const CONTACT = `${REQ}/private/contact`;
  const take = (uid: string, over: Record<string, any> = {}) => updateDoc(doc(db(uid), REQ), stamp({
    status: 'assigned', providerId: uid, providerName: uid, acceptedAt: serverTimestamp(),
    clientPrice: deleteField(), providerPrice: deleteField(), ...over,
  }));
  /** Back to other providers: the client finds another pro, or (refused) the provider tries to pull out. */
  const reopen = (uid: string, over: Record<string, any> = {}) => updateDoc(doc(db(uid), REQ), stamp({
    status: 'pending', providerId: deleteField(), providerName: deleteField(), providerPhone: deleteField(), acceptedAt: deleteField(),
    confirmedAt: deleteField(), readyBy: deleteField(), postedAt: serverTimestamp(), ...over,
  }));
  beforeEach(async () => {
    await seed({});
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), CONTACT), { clientPhone: '0712 345 678' }));
  });

  test('accept → start; only one provider gets it, and only an approved one', async () => {
    await assertFails(take('carol'));
    await assertFails(take('eve'));
    await assertFails(take('bob', { providerId: 'dave' }));
    await assertFails(take('bob', { confirmedAt: serverTimestamp() }));
    await assertSucceeds(take('bob'));
    await assertFails(take('dave'));
    await assertSucceeds(updateDoc(doc(db('bob'), REQ), stamp({ status: 'in-progress', startedAt: serverTimestamp() })));
  });

  test('not an expired request', async () => {
    await seed({ postedAt: Timestamp.fromMillis(Date.now() - 4 * 3600 * 1000) });
    await assertFails(take('bob'));
  });

  test('accepting is final for the provider, before and after starting', async () => {
    await assertSucceeds(take('bob'));
    await assertFails(reopen('bob'));
    await assertFails(reopen('bob', { rejectedProviderIds: arrayUnion('bob') }));
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({ status: 'cancelled', cancelledAt: serverTimestamp() })));
    await updateDoc(doc(db('bob'), REQ), stamp({ status: 'in-progress', startedAt: serverTimestamp() }));
    await assertFails(reopen('bob'));
    await assertFails(reopen('alice', { rejectedProviderIds: arrayUnion('bob') }));
  });

  test('the provider can correct their own number while the job is on, matching their profile', async () => {
    const fix = (uid: string, providerPhone: any, over = {}) => updateDoc(doc(db(uid), REQ), stamp({ providerPhone, ...over }));
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'users/bob'), { phone: '0733 000 111' }));
    for (const status of ['assigned', 'in-progress', 'awaiting-confirmation']) {
      await seed({ status, providerId: 'bob', providerName: 'bob', providerPhone: '0722 000 111' });
      await assertFails(fix('bob', '0700 000 000'));
      await assertFails(fix('bob', deleteField()));
      await assertFails(fix('bob', '0733 000 111', { description: 'x' }));
      await assertFails(fix('dave', '0733 000 111'));
      await assertSucceeds(fix('bob', '0733 000 111'));
    }
    await seed({ status: 'completed', providerId: 'bob', providerName: 'bob' });
    await assertFails(fix('bob', '0733 000 111'));
  });

  test('the client can find another pro before work starts, even hours later; the first one loses access', async () => {
    const swap = { rejectedProviderIds: arrayUnion('bob') };
    await assertSucceeds(take('bob'));
    await assertSucceeds(getDoc(doc(db('bob'), CONTACT)));
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), REQ), { postedAt: Timestamp.fromMillis(Date.now() - 9 * 3600 * 1000) }));
    await assertFails(reopen('eve', swap));
    await assertFails(reopen('alice'));
    await assertFails(reopen('alice', { ...swap, postedAt: Timestamp.fromMillis(Date.now() + 9e7) }));
    await assertSucceeds(reopen('alice', swap));
    await assertFails(getDoc(doc(db('bob'), CONTACT)));
    await assertFails(take('bob'));
    await assertSucceeds(take('dave'));
    await assertSucceeds(getDoc(doc(db('dave'), CONTACT)));
  });

  test("the provider's phone number: only their own, only for this client, and gone when the job is open again or over", async () => {
    await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'users/bob'), { phone: '0722 000 111' }));
    await assertFails(setDoc(doc(db('alice'), 'serviceRequests/req9'), newRequest('alice', { providerPhone: '0722 000 111' })));
    await assertFails(take('bob', { providerPhone: '0700 000 000' }));
    await assertFails(take('dave', { providerPhone: '0722 000 111' }));
    await assertFails(take('bob', { status: 'accepted', providerPhone: '0722 000 111' }));
    await assertSucceeds(take('bob', { providerPhone: '0722 000 111' }));
    await assertSucceeds(getDoc(doc(db('alice'), REQ)));
    await assertFails(getDoc(doc(db('dave'), REQ)));
    await assertFails(getDoc(doc(db('eve'), REQ)));
    const { providerPhone: _, ...keepsPhone } = { providerPhone: 0, status: 'pending', providerId: deleteField(), providerName: deleteField(), acceptedAt: deleteField(), rejectedProviderIds: arrayUnion('bob') };
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp(keepsPhone)));
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ status: 'cancelled', cancelledAt: serverTimestamp(), providerPhone: '0700' })));
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ status: 'cancelled', cancelledAt: serverTimestamp(), providerPhone: deleteField() })));
    await seed({ status: 'awaiting-confirmation', providerId: 'bob', providerName: 'bob', providerPhone: '0722 000 111' });
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ status: 'completed', completedAt: serverTimestamp(), providerPhone: deleteField() })));
  });
});

describe('client confirmation of the provider (requests accepted in older app versions)', () => {
  beforeEach(() => seed({ status: 'accepted', providerId: 'bob', providerName: 'bob', acceptedAt: Timestamp.now() }));

  test('the provider cannot confirm themselves', async () => {
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({ status: 'assigned', confirmedAt: serverTimestamp() })));
  });

  test('another client cannot confirm', async () => {
    await assertFails(updateDoc(doc(db('eve'), REQ), stamp({ status: 'assigned', confirmedAt: serverTimestamp() })));
  });

  test('a rejected provider is not offered the request again', async () => {
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({
      status: 'pending', providerId: deleteField(), providerName: deleteField(), acceptedAt: deleteField(),
      rejectedProviderIds: arrayUnion('bob'),
    })));
    await assertFails(accept('bob'));
    await assertSucceeds(accept('dave'));
  });

  test("the client cannot change the provider's price when confirming", async () => {
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ status: 'assigned', confirmedAt: serverTimestamp(), clientPrice: 100 })));
  });

  test("rejecting can clear the rejected provider's price", async () => {
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({
      status: 'pending', providerId: deleteField(), providerName: deleteField(), acceptedAt: deleteField(),
      clientPrice: deleteField(), providerPrice: deleteField(), rejectedProviderIds: arrayUnion('bob'),
    })));
  });

  test('rejecting must record the rejected provider', async () => {
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({
      status: 'pending', providerId: deleteField(), providerName: deleteField(), acceptedAt: deleteField(),
    })));
  });
});

describe('doing and signing off the work', () => {
  test('only the assigned provider can start the job', async () => {
    await seed({ status: 'assigned', providerId: 'bob', providerName: 'bob' });
    await assertFails(updateDoc(doc(db('dave'), REQ), stamp({ status: 'in-progress', startedAt: serverTimestamp() })));
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ status: 'in-progress', startedAt: serverTimestamp() })));
  });

  test('the provider cannot complete the job without client sign-off', async () => {
    await seed({ status: 'in-progress', providerId: 'bob', providerName: 'bob' });
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({ status: 'completed', completedAt: serverTimestamp() })));
  });

  test('the provider cannot sign off their own work', async () => {
    await seed({ status: 'awaiting-confirmation', providerId: 'bob', providerName: 'bob' });
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({ status: 'completed', completedAt: serverTimestamp() })));
  });

  test('the client cannot sign off work that has not been marked done', async () => {
    await seed({ status: 'in-progress', providerId: 'bob', providerName: 'bob' });
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ status: 'completed', completedAt: serverTimestamp() })));
  });

  test('completed jobs cannot be edited', async () => {
    await seed({ status: 'completed', providerId: 'bob', providerName: 'bob' });
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ budget: 1 })));
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({ providerPrice: 99999 })));
  });
});

describe('editing and cancelling', () => {
  test('the client can edit and cancel while pending', async () => {
    await seed({});
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ description: 'Bathroom sink too', budget: 3000 })));
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ status: 'cancelled', cancelledAt: serverTimestamp() })));
  });

  test('the client cannot set the price: the provider does', async () => {
    await seed({});
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ clientPrice: 100 })));
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ providerPrice: 100 })));
  });

  test('the client can cancel after confirming, before work starts', async () => {
    await seed({ status: 'assigned', providerId: 'bob', providerName: 'bob' });
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ status: 'cancelled', cancelledAt: serverTimestamp() })));
  });

  test('the client cannot cancel once work has started', async () => {
    await seed({ status: 'in-progress', providerId: 'bob', providerName: 'bob' });
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ status: 'cancelled', cancelledAt: serverTimestamp() })));
  });

  test('updates must carry a server timestamp', async () => {
    await seed({});
    await assertFails(updateDoc(doc(db('alice'), REQ), { description: 'no timestamp' }));
  });
});

describe('admin access and roles', () => {
  const asEmail = (uid: string, email: string, verified = true) =>
    env.authenticatedContext(uid, { email, email_verified: verified }).firestore();

  beforeEach(() => seed({}));

  test('both admin accounts can read any request', async () => {
    await assertSucceeds(getDoc(doc(asEmail('admin1', 'wachirakelvin5@gmail.com'), REQ)));
    await assertSucceeds(getDoc(doc(asEmail('admin2', 'taskmolly254@gmail.com'), REQ)));
  });

  test('other or unverified emails are not admins', async () => {
    await assertFails(getDoc(doc(asEmail('mallory', 'mallory@example.com'), REQ)));
    await assertFails(getDoc(doc(asEmail('admin2', 'taskmolly254@gmail.com', false), REQ)));
  });

  test('new users can sign up as a client or provider, but not make themselves admin', async () => {
    const profile = (uid: string, role: string) => ({ uid, email: `${uid}@example.com`, role });
    await assertSucceeds(setDoc(doc(db('newclient'), 'users/newclient'), profile('newclient', 'client')));
    await assertSucceeds(setDoc(doc(db('newpro'), 'users/newpro'), profile('newpro', 'tasker')));
    await assertFails(setDoc(doc(db('sneaky'), 'users/sneaky'), profile('sneaky', 'admin')));
  });
});

describe('task chat', () => {
  const MSGS = `${REQ}/messages`;
  const msg = (uid: string, senderRole: string, extra: Record<string, any> = {}) => ({
    senderId: uid,
    senderRole,
    senderName: uid,
    text: 'Gate code is 1234',
    timestamp: serverTimestamp(),
    ...extra,
  });
  const send = (uid: string, senderRole: string, extra?: Record<string, any>) =>
    addDoc(collection(db(uid), MSGS), msg(uid, senderRole, extra));
  const admin = () => env.authenticatedContext('admin1', { email: 'wachirakelvin5@gmail.com', email_verified: true }).firestore();

  beforeEach(() => seed({ status: 'assigned', providerId: 'bob', providerName: 'Bob' }));

  test('the client and the provider can message each other and read the thread', async () => {
    await assertSucceeds(send('alice', 'client'));
    await assertSucceeds(send('bob', 'provider'));
    await assertSucceeds(getDocs(collection(db('alice'), MSGS)));
    await assertSucceeds(getDocs(collection(db('bob'), MSGS)));
  });

  test('a new provider sees only the chat since they took the task, not the replaced one\'s', async () => {
    const at = (ms: number) => Timestamp.fromMillis(ms);
    const MIN = 60_000, now = Date.now(), accepted = at(now - 10 * MIN);
    await seed({ status: 'assigned', providerId: 'bob', providerName: 'Bob', acceptedAt: accepted, rejectedProviderIds: ['dave'] });
    await env.withSecurityRulesDisabled(async (ctx) => {
      const fs = ctx.firestore();
      for (const [id, when] of [['old', now - 30 * MIN], ['new', now - 5 * MIN]] as const) {
        await setDoc(doc(fs, `${MSGS}/${id}`), { ...msg('alice', 'client'), timestamp: at(when) });
      }
      await setDoc(doc(fs, `${REQ}/photos/1`), { senderId: 'alice', data: 'x', timestamp: at(now - 30 * MIN) });
      await setDoc(doc(fs, `${REQ}/photos/2`), { senderId: 'alice', data: 'x', timestamp: at(now - 5 * MIN) });
    });
    const since = (uid: string, from: Timestamp) => getDocs(query(collection(db(uid), MSGS), where('timestamp', '>=', from), orderBy('timestamp')));
    const seen = await assertSucceeds(since('bob', accepted));
    assert.deepEqual(seen.docs.map((d) => d.id), ['new']);
    await assertFails(getDocs(collection(db('bob'), MSGS)));
    await assertFails(since('bob', at(now - 60 * MIN)));
    await assertFails(getDoc(doc(db('bob'), `${MSGS}/old`)));
    await assertFails(getDoc(doc(db('bob'), `${REQ}/photos/1`)));
    await assertSucceeds(getDoc(doc(db('bob'), `${REQ}/photos/2`)));
    // They can't move the cut-off back, and the replaced provider sees nothing.
    await assertFails(updateDoc(doc(db('bob'), REQ), { acceptedAt: at(now - 60 * MIN), updatedAt: serverTimestamp() }));
    await assertFails(getDocs(collection(db('dave'), MSGS)));
    // The client and the admins still see everything, and both sides can write.
    assert.equal((await assertSucceeds(getDocs(collection(db('alice'), MSGS)))).size, 2);
    assert.equal((await assertSucceeds(getDocs(collection(admin(), MSGS)))).size, 2);
    await assertSucceeds(getDoc(doc(db('alice'), `${REQ}/photos/1`)));
    await assertSucceeds(send('bob', 'provider'));
  });

  test('admins can read the thread', async () => {
    await assertSucceeds(send('alice', 'client'));
    await assertSucceeds(getDocs(collection(admin(), MSGS)));
  });

  test('anyone else can neither read nor write', async () => {
    await assertFails(getDocs(collection(db('eve'), MSGS)));
    await assertFails(getDocs(collection(db(), MSGS)));
    await assertFails(send('eve', 'client'));
  });

  test('cannot pose as the other side or someone else', async () => {
    await assertFails(send('alice', 'provider'));
    await assertFails(send('bob', 'client'));
    await assertFails(addDoc(collection(db('alice'), MSGS), msg('bob', 'provider')));
  });

  test('messages must be valid and server-timestamped', async () => {
    await assertFails(send('alice', 'client', { text: '' }));
    await assertFails(send('alice', 'client', { text: 'x'.repeat(1001) }));
    await assertFails(send('alice', 'client', { timestamp: Timestamp.fromMillis(0) }));
    await assertFails(send('alice', 'client', { extra: 'field' }));
  });

  const JPEG = 'data:image/jpeg;base64,/9j/4AAQ';
  const sendPhoto = (uid: string, senderRole: string, slot = '1', photo: Record<string, any> = {}, message: Record<string, any> = {}) => {
    const fs = db(uid);
    const batch = writeBatch(fs);
    batch.set(doc(fs, `${REQ}/photos/${slot}`), { senderId: uid, data: JPEG, timestamp: serverTimestamp(), ...photo });
    batch.set(doc(collection(fs, MSGS)), msg(uid, senderRole, { text: 'Photo', photo: slot, ...message }));
    return batch.commit();
  };

  test('both sides can send photos, and only they and the admins can open them', async () => {
    await assertSucceeds(sendPhoto('alice', 'client', '1', { data: 'data:image/jpeg;base64,' + 'A'.repeat(199_976) }));
    await assertSucceeds(sendPhoto('bob', 'provider', '20'));
    for (const fs of [db('alice'), db('bob'), admin()]) await assertSucceeds(getDoc(doc(fs, `${REQ}/photos/1`)));
    await assertFails(getDoc(doc(db('eve'), `${REQ}/photos/1`)));
    await assertFails(getDoc(doc(db(), `${REQ}/photos/1`)));
  });

  test('photos are small JPEGs, at most 20 a task, never replaced', async () => {
    await assertFails(sendPhoto('alice', 'client', '1', { data: 'data:image/jpeg;base64,' + 'A'.repeat(200_000) }));
    await assertFails(sendPhoto('alice', 'client', '1', { data: 'data:text/html;base64,AAAA' }));
    await assertFails(sendPhoto('alice', 'client', '1', { data: 'https://example.com/a.jpg' }));
    await assertFails(sendPhoto('alice', 'client', '1', { extra: 'field' }));
    await assertFails(sendPhoto('alice', 'client', '21'));
    await assertFails(sendPhoto('alice', 'client', '0'));
    await assertFails(sendPhoto('alice', 'client', 'x'));
    await assertSucceeds(sendPhoto('alice', 'client', '1'));
    await assertFails(sendPhoto('alice', 'client', '1'));
    await assertFails(sendPhoto('bob', 'provider', '1'));
    await assertFails(deleteDoc(doc(db('alice'), `${REQ}/photos/1`)));
  });

  test('no photos from outsiders, as someone else, without the photo, or once the task closes', async () => {
    await assertFails(sendPhoto('eve', 'client'));
    await assertFails(sendPhoto('alice', 'client', '1', { senderId: 'bob' }));
    await assertFails(send('alice', 'client', { photo: '3' }));
    await assertSucceeds(sendPhoto('alice', 'client'));
    await assertFails(send('bob', 'provider', { photo: '1' }));
    await seed({ status: 'completed', providerId: 'bob', providerName: 'Bob' });
    await assertFails(sendPhoto('alice', 'client', '2'));
    await assertSucceeds(getDoc(doc(db('alice'), `${REQ}/photos/1`)));
  });

  test('messages cannot be edited or deleted, even by admins', async () => {
    let id = '';
    await env.withSecurityRulesDisabled(async (ctx) => {
      id = (await addDoc(collection(ctx.firestore(), MSGS), { ...msg('alice', 'client'), timestamp: Timestamp.now() })).id;
    });
    await assertFails(updateDoc(doc(db('alice'), MSGS, id), { text: 'changed' }));
    await assertFails(deleteDoc(doc(db('alice'), MSGS, id)));
    await assertFails(deleteDoc(doc(admin(), MSGS, id)));
  });

  test('no messages before a provider takes the task or after it closes', async () => {
    await seed({ status: 'pending' });
    await assertFails(send('alice', 'client'));
    await seed({ status: 'completed', providerId: 'bob', providerName: 'Bob' });
    await assertFails(send('alice', 'client'));
    await assertFails(send('bob', 'provider'));
    // ...but the thread can still be read afterwards.
    await assertSucceeds(getDocs(collection(db('alice'), MSGS)));
  });
});

describe('M-Pesa charges', () => {
  const admin = () => env.authenticatedContext('admin1', { email: 'wachirakelvin5@gmail.com', email_verified: true }).firestore();

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const fs = ctx.firestore();
      await setDoc(doc(fs, 'payments/req1_client'), { requestId: 'req1', side: 'client', payerId: 'alice', amount: 45, status: 'paid' });
      await setDoc(doc(fs, 'payments/req1_provider'), { requestId: 'req1', side: 'provider', payerId: 'bob', amount: 50, status: 'pending' });
    });
  });

  test('each side reads only their own record; admins read both', async () => {
    await assertSucceeds(getDoc(doc(db('alice'), 'payments/req1_client')));
    await assertSucceeds(getDoc(doc(db('bob'), 'payments/req1_provider')));
    await assertFails(getDoc(doc(db('bob'), 'payments/req1_client')));
    await assertFails(getDoc(doc(db('alice'), 'payments/req1_provider')));
    await assertFails(getDoc(doc(db('eve'), 'payments/req1_client')));
    await assertSucceeds(getDoc(doc(admin(), 'payments/req1_client')));
    await assertSucceeds(getDoc(doc(admin(), 'payments/req1_provider')));
  });

  test('nobody can create or change them from the app, not even admins', async () => {
    await assertFails(setDoc(doc(db('alice'), 'payments/fake'), { payerId: 'alice', amount: 1, status: 'paid' }));
    await assertFails(updateDoc(doc(db('alice'), 'payments/req1_client'), { status: 'failed' }));
    await assertFails(updateDoc(doc(db('bob'), 'payments/req1_provider'), { status: 'paid' }));
    await assertFails(updateDoc(doc(admin(), 'payments/req1_provider'), { status: 'paid' }));
  });

  test('a client cannot mark their own task as paid', async () => {
    await seed({ status: 'completed', providerId: 'bob', providerName: 'Bob' });
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ paymentStatus: 'paid' })));
    await seed({ status: 'pending' });
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ description: 'x', paymentStatus: 'paid' })));
  });
});

describe('user records are private', () => {
  const admin = () => env.authenticatedContext('admin1', { email: 'wachirakelvin5@gmail.com', email_verified: true }).firestore();
  const taskers = (fs: any) => query(collection(fs, 'users'), where('role', '==', 'tasker'));

  test('signed-out visitors cannot list or read provider records', async () => {
    await assertFails(getDocs(taskers(db())));
    await assertFails(getDoc(doc(db(), 'users/bob')));
  });

  test("signed-in users cannot read or list anyone else's record", async () => {
    await assertFails(getDoc(doc(db('alice'), 'users/bob')));
    await assertFails(getDoc(doc(db('bob'), 'users/alice')));
    await assertFails(getDocs(taskers(db('alice'))));
  });

  test('owners and admins can', async () => {
    await assertSucceeds(getDoc(doc(db('bob'), 'users/bob')));
    await assertSucceeds(getDoc(doc(admin(), 'users/bob')));
    await assertSucceeds(getDocs(taskers(admin())));
  });

  test('owners can still edit their own details', async () => {
    await assertSucceeds(updateDoc(doc(db('bob'), 'users/bob'), { displayName: 'Bob K', phone: '0700', isOnline: true, fcmToken: 't' }));
  });
});

describe('providers cannot verify themselves', () => {
  const admin = () => env.authenticatedContext('admin1', { email: 'wachirakelvin5@gmail.com', email_verified: true }).firestore();
  const submission = (uid: string, overrides: Record<string, any> = {}) => ({
    uid,
    serviceId: 'plumber',
    serviceName: 'Plumber',
    status: 'pending',
    submittedAt: new Date().toISOString(),
    selfie: { dataUrl: 'data:image/jpeg;base64,AAAA' },
    ...overrides,
  });

  test('a provider cannot add service categories to their own record', async () => {
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { services: ['Plumbing & Water', 'Electrical & Solar'] }));
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { services: ['Electrical & Solar'] }));
  });

  test('a provider can drop a category they have', async () => {
    await assertSucceeds(updateDoc(doc(db('dave'), 'users/dave'), { services: ['Repairs & Fundi'] }));
  });

  test('a provider cannot mark themselves verified or change their wallet', async () => {
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { isVerified: true }));
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { walletBalance: 999999 }));
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { 'serviceVerifications.plumber.status': 'verified' }));
  });

  test('new accounts cannot start with categories', async () => {
    await assertFails(setDoc(doc(db('newpro'), 'users/newpro'), { uid: 'newpro', email: 'n@x.com', role: 'tasker', services: ['Plumbing & Water'] }));
  });

  test('an admin can grant categories', async () => {
    await assertSucceeds(updateDoc(doc(admin(), 'users/bob'), { services: arrayUnion('Electrical & Solar') }));
  });

  test('a provider can submit documents for review, only as pending', async () => {
    await assertSucceeds(setDoc(doc(db('bob'), 'providerVerifications/bob_plumber'), submission('bob')));
    await assertFails(setDoc(doc(db('bob'), 'providerVerifications/bob_plumber'), submission('bob', { status: 'verified' })));
    await assertFails(setDoc(doc(db('bob'), 'providerVerifications/bob_plumber'), submission('bob', { reviewedAt: 'now' })));
  });

  test('uploads must be a photo or PDF, within the size limits', async () => {
    const put = (fields: Record<string, any>) =>
      setDoc(doc(db('bob'), 'providerVerifications/bob_plumber'), submission('bob', fields));
    const file = (dataUrl: string, extra: Record<string, any> = {}) =>
      ({ name: 'scan', type: 'image/jpeg', dataUrl, size: 10, uploadedAt: new Date().toISOString(), ...extra });
    const b64 = (chars: number) => 'A'.repeat(chars);

    // What the app sends: a selfie, an ID and a permit or certificate.
    await assertSucceeds(put({
      categoryGroup: 'Plumbing & Water',
      providerName: 'Bob',
      selfie: file('data:image/jpeg;base64,' + b64(150000)),
      idDocument: file('data:application/pdf;base64,' + b64(390000), { idType: 'national_id', idNumber: '12345678' }),
      credential: file('data:image/png;base64,' + b64(390000),
        { credentialType: 'trade_cert', documentNumber: 'NITA-1', issuingAuthority: 'NITA' }),
    }));
    // Every kind in the form's list, without an issuing authority; nothing outside the list.
    for (const credentialType of ['business_permit', 'academic_cert', 'professional_license', 'trade_cert', 'taskmolly_training']) {
      await assertSucceeds(put({ credential: file('data:image/png;base64,AAAA', { credentialType, documentNumber: 'X-1' }) }));
    }
    await assertFails(put({ credential: file('data:image/png;base64,AAAA', { credentialType: 'other', documentNumber: 'X-1' }) }));
    // Other file types, or a selfie that's a PDF.
    await assertFails(put({ idDocument: file('data:application/x-msdownload;base64,' + b64(100)) }));
    await assertFails(put({ credential: file('data:text/html;base64,' + b64(100)) }));
    await assertFails(put({ idDocument: file('https://example.com/id.jpg') }));
    await assertFails(put({ selfie: file('data:application/pdf;base64,' + b64(100)) }));
    await assertFails(put({ selfie: 'data:image/jpeg;base64,AAAA' }));
    // Too large.
    await assertFails(put({ selfie: file('data:image/jpeg;base64,' + b64(200001)) }));
    await assertFails(put({ idDocument: file('data:image/jpeg;base64,' + b64(400001)) }));
    // Unknown fields, on the record or on a file.
    await assertFails(put({ anything: 'else' }));
    await assertFails(put({ selfie: file('data:image/jpeg;base64,AAAA', { note: 'x' }) }));
    await assertFails(put({ idDocument: file('data:image/jpeg;base64,AAAA', { idType: 'driving_licence' }) }));
  });

  test("a provider cannot submit for someone else or under another id", async () => {
    await assertFails(setDoc(doc(db('bob'), 'providerVerifications/carol_plumber'), submission('carol')));
    await assertFails(setDoc(doc(db('bob'), 'providerVerifications/bob_other'), submission('bob')));
  });

  test('only the provider and admins can read verification documents', async () => {
    await assertSucceeds(setDoc(doc(db('bob'), 'providerVerifications/bob_plumber'), submission('bob')));
    await assertSucceeds(getDoc(doc(db('bob'), 'providerVerifications/bob_plumber')));
    await assertSucceeds(getDocs(query(collection(db('bob'), 'providerVerifications'), where('uid', '==', 'bob'))));
    await assertSucceeds(getDocs(collection(admin(), 'providerVerifications')));
    await assertFails(getDoc(doc(db('alice'), 'providerVerifications/bob_plumber')));
    await assertFails(getDoc(doc(db(), 'providerVerifications/bob_plumber')));
    await assertFails(getDocs(collection(db('carol'), 'providerVerifications')));
  });

  test('only an admin can approve', async () => {
    await assertSucceeds(setDoc(doc(db('bob'), 'providerVerifications/bob_plumber'), submission('bob')));
    await assertFails(updateDoc(doc(db('bob'), 'providerVerifications/bob_plumber'), { status: 'verified' }));
    await assertSucceeds(updateDoc(doc(admin(), 'providerVerifications/bob_plumber'), { status: 'verified', reviewedAt: 'now', reviewedBy: 'admin' }));
  });
});

describe('marking a provider verified, and the document lock', () => {
  const admin = () => env.authenticatedContext('admin1', { email: 'wachirakelvin5@gmail.com', email_verified: true }).firestore();

  test('only an admin can mark a provider verified', async () => {
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { docsVerifiedAt: 'now' }));
    await assertFails(setDoc(doc(db('newpro'), 'users/newpro'), { uid: 'newpro', email: 'n@x.com', role: 'tasker', docsVerifiedAt: 'now' }));
    await assertSucceeds(updateDoc(doc(admin(), 'users/bob'), { docsVerifiedAt: 'now' }));
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { docsVerifiedAt: deleteField() }));
    await assertSucceeds(updateDoc(doc(db('bob'), 'users/bob'), { displayName: 'Bob K' }));
  });

  test('what was checked is for admins only', async () => {
    for (const path of ['providerChecks/bob', 'providerChecks/bob/files/older']) {
      await assertSucceeds(setDoc(doc(admin(), path), { uid: 'bob' }));
      await assertSucceeds(getDoc(doc(admin(), path)));
      for (const other of [db('bob'), db('alice'), db()]) {
        await assertFails(getDoc(doc(other, path)));
        await assertFails(setDoc(doc(other, path), { uid: 'bob' }));
      }
      await assertSucceeds(deleteDoc(doc(admin(), path)));
    }
    await assertSucceeds(getDocs(collection(admin(), 'providerChecks')));
  });

  test('the passphrase check is set once, by an admin, and never replaced', async () => {
    const path = 'adminSettings/documentLock';
    await assertFails(setDoc(doc(db('bob'), path), { v: 1 }));
    await assertSucceeds(setDoc(doc(admin(), path), { v: 1 }));
    await assertSucceeds(getDoc(doc(admin(), path)));
    await assertFails(getDoc(doc(db('bob'), path)));
    await assertFails(setDoc(doc(admin(), path), { v: 2 }));
    await assertFails(deleteDoc(doc(admin(), path)));
  });

  test('a provider cannot write locked documents themselves', async () => {
    await assertFails(setDoc(doc(db('bob'), 'providerVerifications/bob_plumber'), {
      uid: 'bob', serviceId: 'plumber', serviceName: 'Plumber', status: 'pending', submittedAt: 'now', locked: { v: 1 },
    }));
  });
});

describe('public provider profiles', () => {
  const profile = (uid: string, overrides: Record<string, any> = {}) => ({
    uid, name: uid, photo: '', services: ['Plumbing & Water'], isOnline: true, updatedAt: serverTimestamp(), ...overrides,
  });

  test('anyone can read them', async () => {
    await assertSucceeds(setDoc(doc(db('bob'), 'providerProfiles/bob'), profile('bob')));
    await assertSucceeds(getDocs(query(collection(db(), 'providerProfiles'), where('isOnline', '==', true))));
  });

  test('a provider can publish their own, with only the categories they were granted', async () => {
    await assertSucceeds(setDoc(doc(db('bob'), 'providerProfiles/bob'), profile('bob')));
    await assertFails(setDoc(doc(db('bob'), 'providerProfiles/bob'), profile('bob', { services: ['Plumbing & Water', 'Electrical & Solar'] })));
  });

  test('no private fields, and not for someone else or a client', async () => {
    await assertFails(setDoc(doc(db('bob'), 'providerProfiles/bob'), profile('bob', { phone: '0700' })));
    await assertFails(setDoc(doc(db('bob'), 'providerProfiles/carol'), profile('carol', { services: ['Cleaning & Domestic'] })));
    await assertFails(setDoc(doc(db('alice'), 'providerProfiles/alice'), profile('alice', { services: [] })));
  });
});

describe('old analytics events (visits now counted by Cloudflare)', () => {
  const admin = () => env.authenticatedContext('admin1', { email: 'wachirakelvin5@gmail.com', email_verified: true }).firestore();
  const event = {
    type: 'page_view', page: '/', sessionId: 'a1b2c3d4e5f6a7b8', visitorId: '0123456789abcdef',
    device: 'mobile', signedIn: false, timestamp: serverTimestamp(),
  };

  test('nobody can write them any more, signed in or not, not even admins', async () => {
    await assertFails(addDoc(collection(db(), 'analytics'), event));
    await assertFails(addDoc(collection(db('alice'), 'analytics'), event));
    await assertFails(addDoc(collection(admin(), 'analytics'), event));
  });

  test('admins can still read the history; nobody else can', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'analytics/e1'), { ...event, timestamp: Timestamp.now() });
    });
    await assertSucceeds(getDocs(collection(admin(), 'analytics')));
    await assertFails(getDocs(collection(db('alice'), 'analytics')));
    await assertFails(getDocs(collection(db(), 'analytics')));
  });
});

describe('unlisted service requests', () => {
  test('nobody can write them from the app (server.ts writes them with admin access)', async () => {
    const req = { email: 'a@x.com', serviceType: 'Dog walking' };
    await assertFails(addDoc(collection(db(), 'unlistedServiceRequests'), req));
    await assertFails(addDoc(collection(db('alice'), 'unlistedServiceRequests'), req));
  });
});

describe('complaints', () => {
  // Same shape as src/components/ComplaintModal.tsx sends.
  const complaint = (overrides: Record<string, any> = {}) => ({
    taskId: 'req1',
    reporterId: 'alice',
    reporterRole: 'client',
    targetId: 'bob',
    reason: 'Unsatisfactory Service',
    comment: 'c'.repeat(350),
    status: 'new',
    timestamp: serverTimestamp(),
    ...overrides,
  });
  const file = (uid: string | undefined, data: Record<string, any>) => addDoc(collection(db(uid), 'complaints'), data);

  test('a signed-in user can file one as themselves', async () => {
    await assertSucceeds(file('alice', complaint()));
    await assertSucceeds(file('bob', complaint({ reporterId: 'bob', reporterRole: 'tasker', targetId: 'alice', reason: 'Abusive Customer' })));
  });

  test('not signed out, not as someone else, and no extra or oversized fields', async () => {
    await assertFails(file(undefined, complaint()));
    await assertFails(file('eve', complaint()));
    await assertFails(file('alice', complaint({ comment: 'c'.repeat(1001) })));
    await assertFails(file('alice', complaint({ status: 'completed' })));
    await assertFails(file('alice', complaint({ attachment: 'x' })));
  });
});

describe('randoms (forum)', () => {
  // The same records src/components/RandomFeed.tsx sends, built by the same code.
  const post = (uid: string | undefined, id = generateRandomId(), overrides: Record<string, any> = {}) =>
    setDoc(doc(db(uid), 'forum', id), { ...buildRandomPost(id, 'Anyone else love rainy Sundays?', serverTimestamp()), ...overrides });
  const comment = (uid: string | undefined, postId: string, overrides: Record<string, any> = {}) => {
    const d = db(uid);
    const batch = writeBatch(d);
    batch.set(doc(collection(d, 'forum', postId, 'comments')), { ...buildRandomComment('Same here!', serverTimestamp()), ...overrides });
    batch.update(doc(d, 'forum', postId), { commentCount: increment(1) });
    return batch.commit();
  };
  const OLD = 'forum/oldpost1';

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'forum/abcd1234'), buildRandomPost('abcd1234', 'Hello', Timestamp.now()));
      // A post from before Randoms (old shape, no hates or comment count).
      await setDoc(doc(ctx.firestore(), OLD), { userId: 'alice', content: 'Hello', likes: 3, timestamp: Timestamp.now() });
      const hoursAgo = (h: number) => Timestamp.fromMillis(Date.now() - h * 3600_000);
      await setDoc(doc(ctx.firestore(), 'forum/day23old'), buildRandomPost('day23old', 'Nearly done', hoursAgo(23)));
      await setDoc(doc(ctx.firestore(), 'forum/day26old'), buildRandomPost('day26old', 'Gone', hoursAgo(26)));
      await setDoc(doc(ctx.firestore(), 'forum/day26old/comments/c1'), buildRandomComment('Gone too', hoursAgo(1)));
    });
  });
  const admin = () => env.authenticatedContext('admin1', { email: 'wachirakelvin5@gmail.com', email_verified: true }).firestore();
  const since = (d: any, hours: number) =>
    getDocs(query(collection(d, 'forum'), where('timestamp', '>', Timestamp.fromMillis(Date.now() - hours * 3600_000)), orderBy('timestamp', 'desc'), limit(50)));

  test('a Random can be read for its day; after that only admins can read it or its comments', async () => {
    for (const d of [db(), db('alice')]) {
      await assertSucceeds(getDoc(doc(d, 'forum/day23old')));
      await assertFails(getDoc(doc(d, 'forum/day26old')));
      await assertFails(getDocs(collection(d, 'forum', 'day26old', 'comments')));
      const snap = await assertSucceeds(since(d, 24));
      if (snap.docs.some((x: any) => x.id === 'day26old')) throw new Error('an expired post was listed');
      await assertFails(since(d, 48));
      await assertFails(getDocs(collection(d, 'forum')));
    }
    await assertSucceeds(getDocs(collection(admin(), 'forum')));
    await assertSucceeds(getDocs(collection(admin(), 'forum', 'day26old', 'comments')));
  });

  test('nobody can react to or comment on a Random after its day', async () => {
    await assertFails(updateDoc(doc(db('eve'), 'forum/day26old'), { likes: increment(1) }));
    await assertFails(comment('eve', 'day26old'));
  });

  test('only admins can remove a Random or a comment', async () => {
    const C = 'forum/day26old/comments/c1';
    for (const d of [db(), db('alice')]) {
      await assertFails(deleteDoc(doc(d, C)));
      await assertFails(deleteDoc(doc(d, 'forum/day26old')));
    }
    await assertSucceeds(comment('eve', 'abcd1234'));
    await assertSucceeds(updateDoc(doc(admin(), 'forum/abcd1234'), { commentCount: increment(-1) }));
    await assertFails(updateDoc(doc(admin(), 'forum/abcd1234'), { commentCount: increment(-1) })); // never below zero
    await assertFails(updateDoc(doc(admin(), 'forum/abcd1234'), { content: 'edited' }));
    await assertSucceeds(deleteDoc(doc(admin(), C)));
    await assertSucceeds(deleteDoc(doc(admin(), 'forum/day26old')));
  });

  test('only admins can post the pinned video, in its exact shape, and anyone can see it', async () => {
    const V = 'forumVideo/current';
    const video = (over: Record<string, any> = {}) => ({ ...buildForumVideo('dQw4w9WgXcQ', 'Fixing a leak', serverTimestamp()), ...over });
    await assertFails(setDoc(doc(db(), V), video()));
    await assertFails(setDoc(doc(db('alice'), V), video()));
    await assertFails(setDoc(doc(admin(), V), video({ youtubeId: 'https://x.com' })));
    await assertFails(setDoc(doc(admin(), V), video({ title: '' })));
    await assertFails(setDoc(doc(admin(), V), video({ extra: 1 })));
    await assertSucceeds(setDoc(doc(admin(), V), video()));
    await assertSucceeds(setDoc(doc(admin(), V), video({ title: 'Next week' })));
    await assertSucceeds(getDoc(doc(db(), V)));
  });

  test('anyone can post a Random, with or without an account, and anyone can read it', async () => {
    await assertSucceeds(post(undefined, 'xyd4954y'));
    await assertSucceeds(post('alice', 'abc12345'));
    await assertSucceeds(getDoc(doc(db(), 'forum/xyd4954y')));
  });

  test('a Random stores nothing about the person, and its ID is unique', async () => {
    await assertFails(post('alice', generateRandomId(), { userId: 'alice' }));
    await assertFails(post('alice', generateRandomId(), { userName: 'Alice' }));
    await assertFails(post('alice', 'XYD4954Y', { randomId: 'XYD4954Y' }));
    await assertFails(post('alice', 'short1', { randomId: 'short1' }));
    await assertFails(post('alice', 'aaaa1111', { randomId: 'bbbb2222' }));
    // Taking an existing ID would overwrite that Random: refused.
    await assertFails(post('bob', 'abcd1234'));
  });

  test('no oversized, empty, pre-liked or back-dated Randoms', async () => {
    await assertFails(post('alice', generateRandomId(), { content: 'x'.repeat(1001) }));
    await assertFails(post('alice', generateRandomId(), { content: '' }));
    await assertFails(post('alice', generateRandomId(), { likes: 500 }));
    await assertFails(post('alice', generateRandomId(), { hates: 1 }));
    await assertFails(post('alice', generateRandomId(), { commentCount: 9 }));
    await assertFails(post('alice', generateRandomId(), { timestamp: Timestamp.fromMillis(0) }));
  });

  test('likes and hates move by one, including switching between them', async () => {
    const R = 'forum/abcd1234';
    await assertSucceeds(updateDoc(doc(db('eve'), R), { likes: increment(1) }));
    await assertSucceeds(updateDoc(doc(db('eve'), R), { likes: increment(-1), hates: increment(1) }));
    await assertSucceeds(updateDoc(doc(db('eve'), R), { hates: increment(-1) }));
    await assertSucceeds(updateDoc(doc(db('eve'), OLD), { hates: increment(1) }));
    await assertSucceeds(updateDoc(doc(db('eve'), OLD), { likes: increment(-1) }));
    // No account needed to react.
    await assertSucceeds(updateDoc(doc(db(), R), { likes: increment(1) }));
    await assertSucceeds(updateDoc(doc(db(), R), { likes: increment(-1), hates: increment(1) }));
  });

  test('counts cannot jump, go negative or come with other edits, and Randoms cannot be deleted', async () => {
    const R = 'forum/abcd1234';
    await assertFails(updateDoc(doc(db('eve'), R), { likes: increment(5) }));
    await assertFails(updateDoc(doc(db('eve'), R), { hates: -1 }));
    await assertFails(updateDoc(doc(db('eve'), R), { commentCount: increment(-1) }));
    await assertFails(updateDoc(doc(db('eve'), R), { likes: increment(1), content: 'edited' }));
    await assertFails(updateDoc(doc(db(), R), { likes: increment(3) }));
    await assertFails(updateDoc(doc(db(), R), { content: 'edited' }));
    await assertFails(deleteDoc(doc(db('alice'), R)));
    await assertFails(deleteDoc(doc(db(), R)));
  });

  test('anyone can comment, with or without an account, and anyone can read comments', async () => {
    await assertSucceeds(comment(undefined, 'abcd1234'));
    await assertSucceeds(comment('eve', 'abcd1234'));
    await assertSucceeds(comment('eve', 'oldpost1'));
    await assertSucceeds(getDocs(collection(db(), 'forum', 'abcd1234', 'comments')));
  });

  test('comments: not on missing Randoms, nothing about the person, no edits or deletes', async () => {
    await assertFails(comment(undefined, 'nopost99'));
    await assertFails(comment('eve', 'nopost99'));
    await assertFails(comment(undefined, 'abcd1234', { userId: 'anon' }));
    await assertFails(comment('eve', 'abcd1234', { userId: 'eve' }));
    await assertFails(comment('eve', 'abcd1234', { content: 'x'.repeat(501) }));
    await assertFails(comment('eve', 'abcd1234', { content: '' }));
  });
});

describe('Random is the only place that works without an account', () => {
  test('signed-out visitors still cannot write anywhere else', async () => {
    const anon = db();
    await assertFails(setDoc(doc(anon, 'users/anon'), { name: 'x' }));
    await assertFails(addDoc(collection(anon, 'serviceRequests'), { title: 'x' }));
    await assertFails(addDoc(collection(anon, 'complaints'), { text: 'x' }));
    await assertFails(addDoc(collection(anon, 'unlistedServiceRequests'), { text: 'x' }));
    await assertFails(addDoc(collection(anon, 'analytics'), { path: '/' }));
    await assertFails(setDoc(doc(anon, 'providerProfiles/anon'), { name: 'x' }));
    await assertFails(setDoc(doc(anon, 'jobs/anon'), { title: 'x' }));
    await assertFails(setDoc(doc(anon, 'taskerProfiles/anon'), { name: 'x' }));
    await assertFails(addDoc(collection(anon, 'providerVerifications'), { a: 1 }));
    await assertFails(addDoc(collection(anon, 'payments'), { a: 1 }));
    await assertFails(addDoc(collection(anon, 'payouts'), { a: 1 }));
    await assertFails(addDoc(collection(anon, 'notifications'), { a: 1 }));
    await assertFails(addDoc(collection(anon, 'serviceRequests', 'req1', 'messages'), { text: 'x' }));
    await assertFails(addDoc(collection(anon, 'somethingNew'), { a: 1 }));
    // Only `comments` is open under a Random, nothing else.
    await assertFails(addDoc(collection(anon, 'forum', 'abcd1234', 'other'), { content: 'x' }));
  });
});

describe('old jobs collection (not used by the app)', () => {
  const admin = () => env.authenticatedContext('admin1', { email: 'wachirakelvin5@gmail.com', email_verified: true }).firestore();
  const job = { clientId: 'alice', taskerId: 'bob', status: 'assigned' };

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'jobs/job1'), job);
      await setDoc(doc(ctx.firestore(), 'jobs/job1/messages/m1'), { senderId: 'alice', text: 'hi' });
    });
  });

  test('nobody can create, change or delete jobs from the app, not even admins', async () => {
    await assertFails(setDoc(doc(db('alice'), 'jobs/new1'), job));
    await assertFails(setDoc(doc(db(), 'jobs/new2'), job));
    await assertFails(updateDoc(doc(db('alice'), 'jobs/job1'), { status: 'completed' }));
    await assertFails(updateDoc(doc(db('bob'), 'jobs/job1'), { status: 'completed' }));
    await assertFails(deleteDoc(doc(db('alice'), 'jobs/job1')));
    await assertFails(setDoc(doc(admin(), 'jobs/new3'), job));
  });

  test('nobody can add messages to a job', async () => {
    await assertFails(setDoc(doc(db('alice'), 'jobs/job1/messages/m2'), { senderId: 'alice', text: 'x' }));
    await assertFails(setDoc(doc(db('bob'), 'jobs/job1/messages/m3'), { senderId: 'bob', text: 'x' }));
  });

  test('only admins can read what is already there', async () => {
    await assertSucceeds(getDoc(doc(admin(), 'jobs/job1')));
    await assertSucceeds(getDoc(doc(admin(), 'jobs/job1/messages/m1')));
    await assertFails(getDoc(doc(db('alice'), 'jobs/job1')));
    await assertFails(getDoc(doc(db('bob'), 'jobs/job1')));
    await assertFails(getDoc(doc(db('alice'), 'jobs/job1/messages/m1')));
    await assertFails(getDoc(doc(db(), 'jobs/job1')));
  });
});

describe('tailoring & alterations', () => {
  const TAILOR = { serviceType: 'Tailoring & Alterations', serviceCategory: 'Tailoring & Alterations', description: '2 trousers - shorten by 3 cm' };
  const NEW_REQ = 'serviceRequests/tailor1';

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/tina'), { uid: 'tina', email: 't@x.com', role: 'tasker', services: ['Tailoring & Alterations'] });
    });
  });

  const acceptAs = (uid: string, extra: Record<string, any> = {}) =>
    updateDoc(doc(db(uid), REQ), stamp({
      status: 'accepted', providerId: uid, providerName: uid, acceptedAt: serverTimestamp(),
      clientPrice: deleteField(), providerPrice: deleteField(), ...extra,
    }));

  test('a tailoring request must say how the garments travel; other services must not', async () => {
    await assertSucceeds(setDoc(doc(db('alice'), NEW_REQ), newRequest('alice', { ...TAILOR, handover: 'drop_off' })));
    await assertFails(setDoc(doc(db('alice'), 'serviceRequests/tailor2'), newRequest('alice', TAILOR)));
    await assertFails(setDoc(doc(db('alice'), 'serviceRequests/tailor3'), newRequest('alice', { ...TAILOR, handover: 'by_drone' })));
    await assertFails(setDoc(doc(db('alice'), 'serviceRequests/plumb1'), newRequest('alice', { handover: 'drop_off' })));
  });

  test('the client cannot set later-stage fields when posting', async () => {
    await assertFails(setDoc(doc(db('alice'), NEW_REQ), newRequest('alice', { ...TAILOR, handover: 'collect', readyBy: '2026-12-05' })));
    await assertFails(setDoc(doc(db('alice'), NEW_REQ), newRequest('alice', { ...TAILOR, handover: 'collect', fittingAt: '2026-12-03T10:00' })));
    await assertFails(setDoc(doc(db('alice'), NEW_REQ), newRequest('alice', { ...TAILOR, handover: 'collect', handoverConfirmedAt: serverTimestamp() })));
  });

  test('a tailor accepts with a ready-by date; without one, or with a bad one, it is refused', async () => {
    await seed({ ...TAILOR, handover: 'drop_off' });
    await assertFails(acceptAs('tina'));
    await assertFails(acceptAs('tina', { readyBy: 'next week' }));
    await assertSucceeds(acceptAs('tina', { readyBy: '2026-12-05' }));
  });

  test('only tailors see and take tailoring requests; other services take no ready-by date', async () => {
    await seed({ ...TAILOR, handover: 'drop_off' });
    await assertFails(acceptAs('bob', { readyBy: '2026-12-05' })); // plumber
    await seed({});
    await assertFails(acceptAs('bob', { readyBy: '2026-12-05' }));
    await assertSucceeds(acceptAs('bob'));
  });

  test('withdrawing or being turned down clears the ready-by date', async () => {
    await seed({ ...TAILOR, handover: 'drop_off', status: 'accepted', providerId: 'tina', providerName: 'Tina', clientPrice: 1500, readyBy: '2026-12-05', acceptedAt: Timestamp.now() });
    const reopen = (uid: string, extra: Record<string, any>) => updateDoc(doc(db(uid), REQ), stamp({
      status: 'pending', providerId: deleteField(), providerName: deleteField(), acceptedAt: deleteField(),
      clientPrice: deleteField(), providerPrice: deleteField(), ...extra,
    }));
    await assertFails(reopen('tina', {}));
    await assertSucceeds(reopen('tina', { readyBy: deleteField() }));
    await seed({ ...TAILOR, handover: 'drop_off', status: 'accepted', providerId: 'tina', providerName: 'Tina', clientPrice: 1500, readyBy: '2026-12-05', acceptedAt: Timestamp.now() });
    await assertSucceeds(reopen('alice', { readyBy: deleteField(), rejectedProviderIds: arrayUnion('tina') }));
  });

  test('while working, the tailor can book or move a fitting; nobody else can', async () => {
    await seed({ ...TAILOR, handover: 'collect', status: 'in-progress', providerId: 'tina', providerName: 'Tina', readyBy: '2026-12-05' });
    await assertSucceeds(updateDoc(doc(db('tina'), REQ), stamp({ fittingAt: '2026-12-03T14:30' })));
    await assertSucceeds(updateDoc(doc(db('tina'), REQ), stamp({ fittingAt: '2026-12-04T09:00' })));
    await assertFails(updateDoc(doc(db('tina'), REQ), stamp({ fittingAt: 'tomorrow' })));
    await assertFails(updateDoc(doc(db('tina'), REQ), stamp({ fittingAt: '2026-12-04T09:00', readyBy: '2026-12-20' })));
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ fittingAt: '2026-12-04T09:00' })));
    await assertFails(updateDoc(doc(db('dave'), REQ), stamp({ fittingAt: '2026-12-04T09:00' })));
  });

  test('the client confirms handing the garments over, once', async () => {
    await seed({ ...TAILOR, handover: 'drop_off', status: 'in-progress', providerId: 'tina', providerName: 'Tina', readyBy: '2026-12-05' });
    await assertFails(updateDoc(doc(db('tina'), REQ), stamp({ handoverConfirmedAt: serverTimestamp() })));
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ handoverConfirmedAt: serverTimestamp() })));
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ handoverConfirmedAt: serverTimestamp() })));
  });

  test('fittings and handover confirmations are for tailoring only, and only while in progress', async () => {
    await seed({ status: 'in-progress', providerId: 'bob', providerName: 'Bob' });
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({ fittingAt: '2026-12-03T14:30' })));
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ handoverConfirmedAt: serverTimestamp() })));
    await seed({ ...TAILOR, handover: 'drop_off', status: 'assigned', providerId: 'tina', providerName: 'Tina', readyBy: '2026-12-05' });
    await assertFails(updateDoc(doc(db('tina'), REQ), stamp({ fittingAt: '2026-12-03T14:30' })));
    await assertFails(updateDoc(doc(db('alice'), REQ), stamp({ handoverConfirmedAt: serverTimestamp() })));
  });

  test('the rest of the flow is unchanged: received, ready, signed off', async () => {
    await seed({ ...TAILOR, handover: 'drop_off', status: 'assigned', providerId: 'tina', providerName: 'Tina', readyBy: '2026-12-05' });
    await assertSucceeds(updateDoc(doc(db('tina'), REQ), stamp({ status: 'in-progress', startedAt: serverTimestamp() })));
    await assertSucceeds(updateDoc(doc(db('tina'), REQ), stamp({ status: 'awaiting-confirmation', providerCompletedAt: serverTimestamp() })));
    await assertSucceeds(updateDoc(doc(db('alice'), REQ), stamp({ status: 'completed', completedAt: serverTimestamp() })));
  });
});

describe('suspended and closed accounts (admin site → Accounts)', () => {
  const admin = () => env.authenticatedContext('admin1', { email: 'wachirakelvin5@gmail.com', email_verified: true }).firestore();
  const suspend = (uid: string, extra: Record<string, any> = {}) =>
    env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), `users/${uid}`), { suspended: true, suspendReason: 'test', ...extra });
    });

  test('an admin can suspend, reactivate and close an account', async () => {
    await assertSucceeds(updateDoc(doc(admin(), 'users/bob'), { suspended: true, suspendedAt: 'x', suspendedBy: 'a', suspendReason: 'r' }));
    await assertSucceeds(updateDoc(doc(admin(), 'users/bob'), { suspended: deleteField(), suspendedAt: deleteField() }));
    await assertSucceeds(setDoc(doc(admin(), 'users/alice'), { uid: 'alice', email: '', role: 'client', deleted: true, suspended: true }));
    await assertSucceeds(deleteDoc(doc(admin(), 'providerProfiles/bob')));
  });

  test('an admin still cannot change an account role', async () => {
    await assertFails(setDoc(doc(admin(), 'users/alice'), { uid: 'alice', email: '', role: 'tasker', deleted: true }));
  });

  test('people cannot suspend, unsuspend or close their own account', async () => {
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { suspended: true }));
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { deleted: true }));
    await suspend('bob');
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { suspended: false }));
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { suspended: deleteField() }));
  });

  test('new accounts cannot start with admin-only fields', async () => {
    await assertFails(setDoc(doc(db('newpro'), 'users/newpro'), { uid: 'newpro', email: 'n@x.com', role: 'tasker', suspended: false }));
  });

  test('a suspended person cannot edit their own record but can still read it', async () => {
    await suspend('bob');
    await assertSucceeds(getDoc(doc(db('bob'), 'users/bob')));
    await assertFails(updateDoc(doc(db('bob'), 'users/bob'), { displayName: 'Bob K' }));
  });

  test('a suspended client cannot post a request', async () => {
    await suspend('alice');
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest()));
  });

  test('a closed account cannot post a request', async () => {
    await suspend('alice', { deleted: true });
    await assertFails(setDoc(doc(db('alice'), REQ), newRequest()));
  });

  test('a suspended provider cannot browse or take open requests', async () => {
    await seed({ status: 'pending' });
    await assertSucceeds(getDoc(doc(db('dave'), REQ)));
    await suspend('bob');
    await assertFails(getDoc(doc(db('bob'), REQ)));
    await assertFails(accept('bob'));
    await assertSucceeds(accept('dave'));
  });

  test('a suspended provider cannot republish their public profile', async () => {
    await suspend('bob');
    await assertFails(setDoc(doc(db('bob'), 'providerProfiles/bob'), {
      uid: 'bob', name: 'Bob', photo: '', services: ['Plumbing & Water'], isOnline: true, updatedAt: serverTimestamp(),
    }));
  });

  test('a suspended person cannot send task messages or file complaints', async () => {
    await seed({ status: 'assigned', providerId: 'bob', providerName: 'Bob' });
    const message = (uid: string, role: string) => addDoc(collection(db(uid), `${REQ}/messages`), {
      senderId: uid, senderRole: role, senderName: uid, text: 'hi', timestamp: serverTimestamp(),
    });
    await assertSucceeds(message('alice', 'client'));
    await suspend('alice');
    await assertFails(message('alice', 'client'));
    await assertSucceeds(message('bob', 'provider'));
    await assertFails(addDoc(collection(db('alice'), 'complaints'), {
      taskId: 'req1', reporterId: 'alice', reporterRole: 'client', targetId: 'bob', reason: 'x', comment: 'y',
      status: 'new', timestamp: serverTimestamp(),
    }));
  });
});

describe('service charges paid by hand', () => {
  const CODE = 'UA12BC34DE';
  const pay = (uid: string, side: string, extra: Record<string, any> = {}, code = CODE) => setDoc(doc(db(uid), `chargePayments/${code}`), {
    requestId: 'req1', side, payerId: uid, amount: side === 'client' ? 45 : 50, status: 'submitted', createdAt: serverTimestamp(), ...extra,
  });
  const admin = () => env.authenticatedContext('boss', { email: 'taskmolly254@gmail.com', email_verified: true }).firestore();

  test('each side enters a code for their own finished job, and a code works once', async () => {
    await seed({ status: 'awaiting-confirmation', providerId: 'bob', providerName: 'Bob' });
    await assertFails(pay('alice', 'client'));
    await assertFails(pay('dave', 'provider'));
    await assertFails(pay('bob', 'provider', { amount: 5 }));
    await assertFails(pay('bob', 'provider', { status: 'received' }));
    await assertFails(pay('bob', 'provider', {}, 'short'));
    await assertSucceeds(pay('bob', 'provider'));
    await seed({ status: 'completed', providerId: 'bob', providerName: 'Bob' });
    await assertFails(pay('alice', 'client'));
    await assertFails(pay('bob', 'provider'));
    await assertSucceeds(pay('alice', 'client', {}, 'UA99BC34DE'));
  });

  test('people read their own codes; only an admin checks them', async () => {
    await seed({ status: 'completed', providerId: 'bob', providerName: 'Bob' });
    await assertSucceeds(pay('alice', 'client'));
    const ref = `chargePayments/${CODE}`;
    await assertSucceeds(getDoc(doc(db('alice'), ref)));
    await assertFails(getDoc(doc(db('bob'), ref)));
    await assertFails(updateDoc(doc(db('alice'), ref), { status: 'received' }));
    await assertSucceeds(updateDoc(doc(admin(), ref), { status: 'not_found', checkedAt: serverTimestamp(), checkedBy: 'x' }));
    await assertFails(updateDoc(doc(admin(), ref), { amount: 1 }));
  });

  test('the client can close a job the provider never marked, only after its day', async () => {
    const close = () => updateDoc(doc(db('alice'), REQ), stamp({ status: 'completed', completedAt: serverTimestamp() }));
    const day = (ms: number) => new Date(Date.now() + 3 * 36e5 + ms).toISOString().slice(0, 10);
    for (const status of ['assigned', 'in-progress']) {
      await seed({ status, providerId: 'bob', providerName: 'Bob', scheduledDate: day(0) });
      await assertFails(close());
      await seed({ status, providerId: 'bob', providerName: 'Bob', scheduledDate: day(-864e5) });
      await assertFails(updateDoc(doc(db('bob'), REQ), stamp({ status: 'completed', completedAt: serverTimestamp() })));
      await assertSucceeds(close());
    }
  });
});

describe('reviews', () => {
  const review = (uid: string, extra: Record<string, any> = {}, id = 'req1') => setDoc(doc(db(uid), `reviews/${id}`), {
    providerId: 'bob', clientId: uid, serviceType: newRequest().serviceType, rating: 4, comment: 'Neat', createdAt: serverTimestamp(), ...extra,
  });

  test('only the client of a finished job reviews its provider, once', async () => {
    await seed({ status: 'awaiting-confirmation', providerId: 'bob', providerName: 'Bob' });
    await assertFails(review('alice'));
    await seed({ status: 'completed', providerId: 'bob', providerName: 'Bob' });
    await assertFails(review('bob'));
    await assertFails(review('dave'));
    await assertFails(review('alice', { providerId: 'dave' }));
    for (const rating of [0, 6, 4.5, '5']) await assertFails(review('alice', { rating }));
    await assertFails(review('alice', { comment: 'x'.repeat(501) }));
    await assertFails(review('alice', { serviceType: 'Something else' }));
    await assertSucceeds(getDoc(doc(db('alice'), 'reviews/req1')));
    await assertSucceeds(review('alice'));
    await assertFails(review('alice', { rating: 1 }));
    await assertFails(deleteDoc(doc(db('bob'), 'reviews/req1')));
  });

  test('a provider lists only their own reviews', async () => {
    await seed({ status: 'completed', providerId: 'bob', providerName: 'Bob' });
    await assertSucceeds(review('alice'));
    await assertSucceeds(getDocs(query(collection(db('bob'), 'reviews'), where('providerId', '==', 'bob'))));
    await assertFails(getDocs(query(collection(db('dave'), 'reviews'), where('providerId', '==', 'bob'))));
    await assertFails(getDoc(doc(db('dave'), 'reviews/req1')));
    await assertFails(getDoc(doc(db(), 'reviews/req1')));
  });
});

describe('a provider who never turned up', () => {
  const day = (offset: number) => new Date(Date.now() + 3 * 36e5 + offset * 864e5).toISOString().slice(0, 10);
  const taken = (fields: Record<string, any>) => seed({ providerId: 'bob', providerName: 'Bob', scheduledDate: day(-2), ...fields });
  /** Cancels the job, posts it again and files the report in one save, as createServiceRequest does. */
  const report = (uid = 'alice') => {
    const fs = db(uid);
    const batch = writeBatch(fs);
    batch.set(doc(fs, 'serviceRequests/req2'), newRequest(uid, { rejectedProviderIds: ['bob'] }));
    batch.update(doc(fs, REQ), stamp({ status: 'cancelled', cancelledAt: serverTimestamp(), providerPhone: deleteField() }));
    batch.set(doc(collection(fs, 'complaints')), { ...noShowComplaint({ id: 'req1', providerId: 'bob', serviceType: 'Indoor Cleaning', scheduledDate: day(-2) }, uid), timestamp: serverTimestamp() });
    return batch.commit();
  };

  test('the client can report it and post the job again, and that provider cannot take it', async () => {
    await taken({ status: 'assigned', providerPhone: '0722 000 111' });
    await assertSucceeds(report());
    await assertFails(updateDoc(doc(db('bob'), 'serviceRequests/req2'), stamp({
      status: 'assigned', providerId: 'bob', providerName: 'Bob', acceptedAt: serverTimestamp(),
    })));
  });

  /** A start time this many minutes ago (or ahead), as the app saves it, in Nairobi time. */
  const startingIn = (minutes: number) => {
    const d = new Date(Date.now() + 3 * 36e5 + minutes * 6e4);
    const h = d.getUTCHours();
    return { scheduledDate: d.toISOString().slice(0, 10), scheduledTimeSlot: `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` };
  };
  const reopen = () => env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'serviceRequests/req2')));

  test('from 10 minutes after the start time, even when the provider tapped Start job', async () => {
    await taken({ status: 'in-progress', startedAt: Timestamp.now(), ...startingIn(-8) });
    await assertFails(report());
    await taken({ status: 'in-progress', startedAt: Timestamp.now(), ...startingIn(-12) });
    await assertSucceeds(report());
    await reopen();
    // Midnight and noon, and an older request without a clear time.
    for (const scheduledTimeSlot of ['12:00 AM', '12:00 PM', 'Morning', undefined]) {
      const slot = scheduledTimeSlot ? { scheduledTimeSlot } : {};
      await taken({ status: 'in-progress', ...slot });
      await assertSucceeds(report());
      await reopen();
      await taken({ status: 'in-progress', scheduledDate: day(1), ...slot });
      await assertFails(report());
    }
  });

  test('once marked complete, only when it was started after its day', async () => {
    await taken({ status: 'awaiting-confirmation', startedAt: Timestamp.now() });
    await assertSucceeds(report());
    await reopen();
    for (const fields of [{ startedAt: Timestamp.fromMillis(Date.now() - 2 * 864e5) }, {}, { scheduledDate: day(0), startedAt: Timestamp.now() }]) {
      await taken({ status: 'awaiting-confirmation', ...fields });
      await assertFails(report());
    }
  });

  test('only by the client of that job', async () => {
    await taken({ status: 'assigned' });
    await assertFails(report('eve'));
    await taken({ status: 'in-progress' });
    await assertFails(report('eve'));
    await assertFails(updateDoc(doc(db('bob'), REQ), stamp({ status: 'cancelled', cancelledAt: serverTimestamp() })));
  });
});
