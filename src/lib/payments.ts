import { auth } from '../firebase';

/** Address of the payment server (server.ts), e.g. https://….run.app. Blank = M-Pesa is off. */
const PAYMENTS_URL = String(import.meta.env.VITE_PAYMENTS_URL || '').replace(/\/+$/, '');

/**
 * After the client signs a job off: asks the server to send the M-Pesa prompts, KES 45 to the client and
 * KES 50 to the provider. Returns what to tell the client, or null if there is nothing to say. Never
 * throws: the job is signed off whether or not the prompts go out.
 */
export async function sendChargePrompts(requestId: string): Promise<string | null> {
  if (!PAYMENTS_URL || !auth.currentUser) return null;
  try {
    const res = await fetch(`${PAYMENTS_URL}/api/payment/charge-job`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
      body: JSON.stringify({ requestId }),
    });
    const data = await res.json();
    return data.status === 'sent' ? data.message : null;
  } catch (err) {
    console.error('Payment prompt failed:', err);
    return null;
  }
}
