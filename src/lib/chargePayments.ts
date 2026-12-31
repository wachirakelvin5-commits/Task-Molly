import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { amountFor, type ChargePayment, type Side } from './serviceCharge';

/** Codes people entered after sending their service charge. Rules: match /chargePayments in firestore.rules. */
export const CHARGE_PAYMENTS = 'chargePayments';

/** Fails with permission-denied when the code was already used: a saved code can't be replaced. */
export function submitChargeCode(code: string, requestId: string, side: Side, payerId: string) {
  return setDoc(doc(db, CHARGE_PAYMENTS, code), {
    requestId, side, payerId, amount: amountFor(side), status: 'submitted', createdAt: serverTimestamp(),
  });
}

/** Admin: whether the money for this code arrived. "not_found" brings the pay pop-up back for that person. */
export function checkCharge(code: string, status: ChargePayment['status']) {
  return updateDoc(doc(db, CHARGE_PAYMENTS, code), {
    status, checkedAt: serverTimestamp(), checkedBy: auth.currentUser?.email || '',
  });
}
