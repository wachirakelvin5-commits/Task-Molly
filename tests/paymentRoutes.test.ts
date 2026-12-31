// The M-Pesa charge routes against the Firestore emulator, with a stand-in for Safaricom.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run with npm run test:rules (needs the Firestore emulator)');

const TOKEN = 't'.repeat(32);
Object.assign(process.env, {
  MPESA_ENV: 'sandbox', MPESA_CONSUMER_KEY: 'k', MPESA_CONSUMER_SECRET: 's', MPESA_SHORTCODE: '174379', MPESA_PASSKEY: 'p',
  MPESA_PARTY_B: '174379', MPESA_CALLBACK_BASE_URL: 'https://pay.example', MPESA_CALLBACK_TOKEN: TOKEN,
});

const fbApp = initializeApp({ projectId: 'demo-payments' }, 'payments-test');
const db = getFirestore(fbApp);
const users: Record<string, any> = {
  alice: { uid: 'alice' }, bob: { uid: 'bob' }, eve: { uid: 'eve' },
  admin: { uid: 'admin', email: 'wachirakelvin5@gmail.com', email_verified: true },
  fakeAdmin: { uid: 'fake', email: 'wachirakelvin5@gmail.com', email_verified: false },
};
const auth: any = { verifyIdToken: async (t: string) => { if (!users[t]) throw new Error('bad token'); return users[t]; } };

let server: Server;
let base = '';
let pushes: any[] = [];
let push: () => Response | Promise<Response>;
let query: () => Response;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const realFetch = globalThis.fetch;

before(async () => {
  globalThis.fetch = (async (url: any, init: any) => {
    const u = String(url);
    if (!u.startsWith('https://sandbox.safaricom.co.ke')) return realFetch(url, init);
    if (u.includes('/oauth/')) return json({ access_token: 'x', expires_in: '3599' });
    if (u.includes('/stkpushquery/')) return query();
    pushes.push(JSON.parse(init.body));
    return push();
  }) as typeof fetch;
  const { registerPaymentRoutes } = await import('../server/paymentRoutes');
  const app = express();
  app.use(express.json());
  registerPaymentRoutes(app, db, auth);
  await new Promise<void>((done) => { server = app.listen(0, '127.0.0.1', done); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  globalThis.fetch = realFetch;
  server.closeAllConnections();
  server.close();
  await deleteApp(fbApp);
});

let job = '';
let n = 0;
beforeEach(async () => {
  job = `job${++n}`;
  pushes = [];
  push = () => json({ ResponseCode: '0', CheckoutRequestID: `ws_${pushes.length}`, MerchantRequestID: 'm' });
  query = () => json({ errorMessage: 'The transaction is being processed' }, 500);
  await db.doc(`serviceRequests/${job}`).set({ clientId: 'alice', providerId: 'bob', status: 'completed', taskNumber: 7, clientPrice: 9000, budget: 9000 });
  await db.doc(`serviceRequests/${job}/private/contact`).set({ clientPhone: '0712345678' });
  await db.doc('users/bob').set({ phone: '+254722000000' });
});

async function charge(as: string, body: any = {}) {
  const res = await realFetch(`${base}/api/payment/charge-job`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${as}` },
    body: JSON.stringify({ requestId: job, ...body }),
  });
  return { http: res.status, body: await res.json() as any };
}
const record = async (side: string) => (await db.doc(`payments/${job}_${side}`).get()).data();
const age = (side: string, minutes: number) => db.doc(`payments/${job}_${side}`).update({ promptedAt: Timestamp.fromMillis(Date.now() - minutes * 60000) });
async function callback(side: string, attempt: number, o: { code?: number; amount?: number; receipt?: string; token?: string } = {}) {
  const { code = 0, amount = side === 'client' ? 45 : 50, receipt = 'R1', token = TOKEN } = o;
  const res = await realFetch(`${base}/api/payment/stk-callback/${token}/${job}_${side}/${attempt}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ Body: { stkCallback: {
      CheckoutRequestID: 'ws', ResultCode: code, ResultDesc: 'd',
      ...(code === 0 ? { CallbackMetadata: { Item: [{ Name: 'Amount', Value: amount }, { Name: 'MpesaReceiptNumber', Value: receipt }] } } : {}),
    } } }),
  });
  return res.status;
}

describe('charging a job', () => {
  test('sign-off sends KES 45 to the client and KES 50 to the provider, never the job price', async () => {
    const r = await charge('alice');
    assert.equal(r.body.status, 'sent');
    assert.equal(r.body.amount, 45);
    assert.equal(JSON.stringify(r.body).includes('provider'), false);
    assert.deepEqual(pushes.map((p) => [p.PhoneNumber, p.Amount]).sort(), [['254712345678', 45], ['254722000000', 50]]);
    assert.equal((await record('client'))?.payerId, 'alice');
    assert.equal((await record('provider'))?.payerId, 'bob');
  });

  test('both sides pay, and each is recorded separately', async () => {
    await charge('alice');
    await callback('client', 1, { receipt: 'C1' });
    assert.equal((await record('client'))?.status, 'paid');
    assert.equal((await record('provider'))?.status, 'pending');
    await callback('provider', 1, { receipt: 'P1' });
    assert.equal((await record('provider'))?.mpesaReceipt, 'P1');
    // The rate card isn't filled in, so the fee is unknown rather than 0.
    assert.equal((await db.doc(`serviceRequests/${job}`).get()).data()?.collectionFeeKes, null);
    assert.equal((await charge('alice')).body.status, 'paid');
    assert.equal(pushes.length, 2);
  });

  test('only a completed job can be charged, and only by the people on it or an admin', async () => {
    assert.equal((await charge('eve')).http, 404);
    assert.equal((await charge('fakeAdmin')).http, 404);
    assert.equal((await charge('nobody')).http, 401);
    await db.doc(`serviceRequests/${job}`).update({ status: 'awaiting-confirmation' });
    assert.equal((await charge('alice')).http, 409);
    assert.equal((await charge('admin')).http, 409);
    assert.equal(pushes.length, 0);
  });

  test('a double tap sends one prompt', async () => {
    const both = await Promise.all([charge('bob'), charge('bob')]);
    assert.deepEqual(both.map((r) => r.body.status).sort(), ['sent', 'waiting']);
    assert.equal(pushes.length, 1);
  });

  test('a client cannot keep prompting the provider; the provider and an admin can retry', async () => {
    await charge('alice');
    await callback('client', 1, { code: 1032 });
    await callback('provider', 1, { code: 1032 });
    pushes = [];
    await charge('alice');
    assert.deepEqual(pushes.map((p) => p.Amount), [45]);
    await charge('bob', { phone: '0733000000' });
    assert.deepEqual([pushes[1].Amount, pushes[1].PhoneNumber], [50, '254733000000']);
    await callback('client', 2, { code: 1 });
    await callback('provider', 2, { code: 1 });
    const r = await charge('admin');
    assert.deepEqual([r.body.client.status, r.body.provider.status], ['sent', 'sent']);
  });

  test('prompts stop after six', async () => {
    for (let i = 1; i <= 6; i++) { await charge('bob'); await callback('provider', i, { code: 1032 }); }
    assert.equal((await charge('bob')).body.status, 'error');
    assert.equal(pushes.length, 6);
  });

  test('a missing or wrong phone number is refused, not guessed', async () => {
    await db.doc('users/bob').set({});
    assert.match((await charge('bob')).body.message, /Enter an M-Pesa number/);
    assert.match((await charge('alice', { phone: '123' })).body.message, /Enter an M-Pesa number/);
    assert.equal(pushes.length, 0);
  });
});

describe('when Safaricom is unclear', () => {
  test('a lost reply: asks what happened and never charges a paid client again', async () => {
    await charge('alice');
    await age('client', 5);
    query = () => json({ ResponseCode: '0', ResultCode: '0', ResultDesc: 'ok' });
    pushes = [];
    assert.equal((await charge('alice')).body.status, 'paid');
    assert.equal(pushes.length, 0);
    await callback('client', 1, { receipt: 'LATE' });
    const r = await record('client');
    assert.equal(r?.mpesaReceipt, 'LATE');
    assert.equal(r?.extraReceipts, undefined);
  });

  test('no answer yet: waits, then allows a new prompt after half an hour', async () => {
    await charge('bob');
    await age('provider', 5);
    assert.equal((await charge('bob')).body.status, 'waiting');
    await age('provider', 31);
    assert.equal((await charge('bob')).body.status, 'sent');
  });

  test('a refused prompt can be retried at once; a timeout has to wait', async () => {
    push = () => json({ errorMessage: 'Bad request' }, 400);
    assert.equal((await charge('bob')).body.status, 'error');
    assert.equal((await record('provider'))?.status, 'failed');
    push = () => { throw new Error('timeout'); };
    assert.equal((await charge('bob')).body.status, 'error');
    assert.equal((await record('provider'))?.status, 'pending');
    assert.equal((await charge('bob')).body.status, 'waiting');
    await callback('provider', 2);
    assert.equal((await record('provider'))?.status, 'paid');
  });

  test('an old prompt failing does not cancel a newer one, and paying twice is flagged', async () => {
    await charge('bob');
    await age('provider', 31);
    await charge('bob');
    await callback('provider', 1, { code: 1037 });
    assert.equal((await record('provider'))?.status, 'pending');
    await callback('provider', 1, { receipt: 'A' });
    await callback('provider', 2, { receipt: 'B' });
    await callback('provider', 2, { receipt: 'B' });
    const r = await record('provider');
    assert.equal(r?.mpesaReceipt, 'A');
    assert.deepEqual(r?.extraReceipts, ['B']);
  });
});

test('callbacks need the secret and the right amount', async () => {
  await charge('bob');
  assert.equal(await callback('provider', 1, { token: 'wrong' }), 403);
  assert.equal((await record('provider'))?.status, 'pending');
  await callback('provider', 1, { amount: 1 });
  assert.equal((await record('provider'))?.status, 'amount-mismatch');
});
