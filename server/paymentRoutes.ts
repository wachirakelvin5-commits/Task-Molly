// M-Pesa routes for server.ts. Task Molly collects only its own two flat charges for a completed job:
// the service charge from the client and the platform fee from the provider (src/lib/requestModel.ts).
// It never collects, holds or pays out the job price: the client pays the provider directly.
//
//   POST /api/payment/charge-job   signed in: { requestId, phone? } -> STK prompt(s)
//        client    their own charge, and the provider's first prompt (this is called at sign-off)
//        provider  their own charge
//        admin     both charges
//   POST /api/payment/stk-callback/:token/:paymentId/:attempt     Safaricom only
//
// Each charge has one record, payments/{requestId}_{client|provider}, which says whether it's paid.

import type { Express, Request, Response } from 'express';
import type { DocumentData, Firestore } from 'firebase-admin/firestore';
import { FieldValue } from 'firebase-admin/firestore';
import type { Auth, DecodedIdToken } from 'firebase-admin/auth';
import { timingSafeEqual } from 'crypto';
import { ADMIN_EMAILS } from '../src/lib/admin.ts';
import { chargeFor } from '../src/lib/requestModel.ts';
import {
  DarajaRefused, readConfig, isCollectionReady, normalizePhone, collectionFee, rateCardDate,
  stkPushBody, sendStkPush, queryStkPush, parseStkCallback,
} from './mpesa.ts';

type Side = 'client' | 'provider';
type Outcome = { status: 'sent' | 'waiting' | 'paid' | 'error'; amount: number; message: string };

/** An STK prompt expires after about a minute; allow a new one after this. */
const PROMPT_RETRY_MS = 2 * 60 * 1000;
/** If Safaricom still can't say what happened to a prompt after this long, allow a new one. */
const UNKNOWN_RESULT_MS = 30 * 60 * 1000;
/** Prompts one person can trigger for a charge. After that an admin has to send it. */
const MAX_PROMPTS = 6;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function signedInUser(auth: Auth, req: Request): Promise<DecodedIdToken> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new HttpError(401, 'Sign in first');
  try {
    return await auth.verifyIdToken(token);
  } catch {
    throw new HttpError(401, 'Sign in again');
  }
}

function isAdminToken(user: DecodedIdToken): boolean {
  return !!user.email && user.email_verified === true && ADMIN_EMAILS.includes(user.email.toLowerCase());
}

const paymentId = (requestId: string, side: Side) => `${requestId}_${side}`;
const promptAge = (payment: DocumentData) => Date.now() - (payment.promptedAt?.toMillis?.() || 0);

export function registerPaymentRoutes(app: Express, db: Firestore, auth: Auth) {
  const config = readConfig();
  console.log(`[M-Pesa] charges ${isCollectionReady(config) ? 'ON' : 'off'} (${config.baseUrl})`);

  const requests = db.collection('serviceRequests');
  const payments = db.collection('payments');

  /** Saves what happened to a prompt. A charge that is paid stays paid. */
  async function settle(id: string, attempt: number, result: {
    paid: boolean; amount?: number | null; receipt?: string | null; resultCode: number; resultDesc: string;
  }) {
    await db.runTransaction(async (tx) => {
      const ref = payments.doc(id);
      const payment = (await tx.get(ref)).data();
      if (!payment) return;
      const receipt = result.receipt ?? null;

      if (payment.status === 'paid') {
        if (!result.paid || !receipt || receipt === payment.mpesaReceipt) return;
        if (!payment.mpesaReceipt && attempt === payment.paidAttempt) {
          // We learned it was paid by asking Safaricom, which doesn't give the receipt. This is it.
          tx.update(ref, { mpesaReceipt: receipt, updatedAt: FieldValue.serverTimestamp() });
        } else {
          console.error(`[M-Pesa] ${id} was paid twice; refund ${receipt}`);
          tx.update(ref, { extraReceipts: FieldValue.arrayUnion(receipt), updatedAt: FieldValue.serverTimestamp() });
        }
        return;
      }

      // An old prompt failing says nothing about the newer one. A payment counts whichever prompt it came from.
      if (!result.paid && (payment.status !== 'pending' || attempt !== payment.attempt)) return;

      const mismatch = result.paid && result.amount != null && result.amount !== payment.amount;
      const paid = result.paid && !mismatch;
      const otherSide: Side = payment.side === 'client' ? 'provider' : 'client';
      const other = paid ? (await tx.get(payments.doc(paymentId(payment.requestId, otherSide)))).data() : undefined;
      const task = await tx.get(requests.doc(payment.requestId));

      tx.update(ref, {
        status: paid ? 'paid' : mismatch ? 'amount-mismatch' : 'failed',
        resultCode: result.resultCode, resultDesc: result.resultDesc, mpesaReceipt: receipt,
        paidAmount: result.amount ?? (paid ? payment.amount : null),
        ...(paid ? { paidAt: FieldValue.serverTimestamp(), paidAttempt: attempt } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
      if (paid && task.exists) {
        // Copied onto the task so the admin reports can show M-Pesa fees against income. Unknown stays null.
        const fees = [payment.feeKes, ...(other?.status === 'paid' ? [other.feeKes] : [])];
        const total = fees.some((f) => f == null) ? null : fees.reduce((a, b) => a + b, 0);
        tx.update(task.ref, { collectionFeeKes: total });
      }
    });
  }

  /** Sends one side its prompt, unless it has paid or already has a prompt on its phone. */
  async function prompt(requestId: string, side: Side, o: { phone?: unknown; byAdmin: boolean; firstOnly?: boolean }): Promise<Outcome | null> {
    const id = paymentId(requestId, side);
    const ref = payments.doc(id);

    // If an earlier prompt was never answered for, ask Safaricom before sending another: its reply
    // may have been lost after the person paid.
    const before = (await ref.get()).data();
    if (before && o.firstOnly) return null;
    if (before?.status === 'pending' && before.checkoutRequestId && promptAge(before) >= PROMPT_RETRY_MS) {
      const answer = await queryStkPush(config, before.checkoutRequestId);
      if (answer) {
        await settle(id, before.attempt, { paid: answer.resultCode === 0, ...answer });
      } else if (promptAge(before) < UNKNOWN_RESULT_MS) {
        return { status: 'waiting', amount: before.amount, message: 'M-Pesa has not confirmed the last payment yet. Try again in a few minutes.' };
      }
    }

    // Reserve the prompt in one transaction so a double tap can't send two.
    const reserved = await db.runTransaction(async (tx): Promise<Outcome | { attempt: number; amount: number; phone: string; reference: string }> => {
      const [task, payment] = [(await tx.get(requests.doc(requestId))).data(), (await tx.get(ref)).data()];
      const amount = task ? chargeFor(task, side) : 0;
      const payerId = side === 'client' ? task?.clientId : task?.providerId;
      if (!task || !amount || !payerId) throw new HttpError(409, 'This job is not completed yet');
      if (payment?.status === 'paid') return { status: 'paid', amount: payment.amount, message: 'This charge is already paid' };
      if (payment?.status === 'amount-mismatch') throw new HttpError(409, 'Task Molly is checking your payment');
      if (payment?.status === 'pending' && promptAge(payment) < PROMPT_RETRY_MS) {
        return { status: 'waiting', amount, message: 'A payment prompt was just sent. Check your phone.' };
      }
      if (!o.byAdmin && (payment?.attempt || 0) >= MAX_PROMPTS) throw new HttpError(429, 'Too many payment prompts. Contact Task Molly.');

      let phone = normalizePhone(o.phone);
      if (o.phone && !phone) throw new HttpError(400, 'Enter an M-Pesa number like 0712 345 678');
      if (!phone && side === 'client') {
        // The number is in the request's private record (older requests still have it on the task).
        const contact = (await tx.get(requests.doc(requestId).collection('private').doc('contact'))).data();
        phone = normalizePhone(contact?.clientPhone ?? task.clientPhone);
      }
      if (!phone) {
        const profile = (await tx.get(db.collection('users').doc(payerId))).data();
        phone = normalizePhone(profile?.phone);
      }
      if (!phone) throw new HttpError(400, 'Enter an M-Pesa number like 0712 345 678');

      const attempt = (payment?.attempt || 0) + 1;
      const fee = collectionFee(amount);
      tx.set(ref, {
        requestId, side, payerId, amount, phone, attempt, status: 'pending',
        feeKes: fee, feeRateCardDate: rateCardDate(), feeKnown: fee != null,
        createdAt: payment?.createdAt ?? FieldValue.serverTimestamp(),
        promptedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      });
      return { attempt, amount, phone, reference: `TM${task.taskNumber ?? requestId}` };
    });
    if ('status' in reserved) return reserved;

    try {
      const sent = await sendStkPush(config, stkPushBody(config, { ...reserved, paymentId: id }));
      await ref.update({ checkoutRequestId: sent.checkoutRequestId, merchantRequestId: sent.merchantRequestId });
    } catch (error) {
      // Only a clear refusal means no prompt went out. After a timeout it may have, so the record stays
      // pending: a second prompt has to wait, and a payment is still counted when Safaricom reports it.
      if (error instanceof DarajaRefused) {
        await settle(id, reserved.attempt, { paid: false, resultCode: -1, resultDesc: error.message });
      }
      throw error;
    }
    return { status: 'sent', amount: reserved.amount, message: `Check your phone and enter your M-Pesa PIN to pay Task Molly KES ${reserved.amount}` };
  }

  app.post('/api/payment/charge-job', async (req: Request, res: Response) => {
    try {
      if (!isCollectionReady(config)) throw new HttpError(503, 'M-Pesa payments are not switched on yet');
      const user = await signedInUser(auth, req);
      const requestId = String(req.body?.requestId || '');
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(requestId)) throw new HttpError(400, 'Missing task');
      const task = (await requests.doc(requestId).get()).data();
      const own: Side | null = task?.clientId === user.uid ? 'client' : task?.providerId === user.uid ? 'provider' : null;
      const byAdmin = !own && isAdminToken(user);
      if (!task || (!own && !byAdmin)) throw new HttpError(404, 'Task not found');
      if (task.status !== 'completed') throw new HttpError(409, 'This job is not completed yet');

      const run = async (side: Side, options: { phone?: unknown; byAdmin: boolean; firstOnly?: boolean }): Promise<Outcome | null> => {
        try {
          return await prompt(requestId, side, options);
        } catch (error) {
          if (!(error instanceof HttpError)) console.error(`[M-Pesa] ${side} prompt failed:`, error);
          return {
            status: 'error', amount: chargeFor(task, side),
            message: error instanceof HttpError ? error.message : 'M-Pesa did not accept the request. Try again shortly.',
          };
        }
      };

      if (byAdmin) {
        const [client, provider] = await Promise.all([run('client', { byAdmin }), run('provider', { byAdmin })]);
        return res.json({ client, provider });
      }
      const [mine] = await Promise.all([
        run(own!, { byAdmin, phone: req.body?.phone }),
        // The client's sign-off sends the provider's first prompt. Only the provider or an admin can send
        // more, and the client isn't told how it went.
        own === 'client' ? run('provider', { byAdmin, firstOnly: true }) : null,
      ]);
      return res.json(mine);
    } catch (error) {
      if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
      console.error('[M-Pesa] charge failed:', error);
      return res.status(502).json({ error: 'The payment could not be started. Try again shortly.' });
    }
  });

  app.post('/api/payment/stk-callback/:token/:paymentId/:attempt', async (req, res) => {
    if (!config.callbackToken || !sameSecret(String(req.params.token), config.callbackToken)) return res.status(403).end();
    const result = parseStkCallback(req.body);
    const attempt = Number(req.params.attempt);
    if (result && Number.isInteger(attempt)) {
      try {
        await settle(String(req.params.paymentId), attempt, { paid: result.resultCode === 0, ...result });
      } catch (error) {
        console.error('[M-Pesa] STK callback could not be saved:', error);
      }
    }
    // Always answer 200 to Safaricom. If saving failed, the next prompt asks Safaricom what happened first.
    return res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  });
}
