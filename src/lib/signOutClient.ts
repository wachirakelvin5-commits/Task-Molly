import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

/** Signs the client out and reloads on the public landing page, so nothing of theirs stays on screen. */
export async function signOutClient(): Promise<void> {
  try {
    await signOut(auth);
  } catch (err) {
    console.error('Logout error:', err);
  } finally {
    window.location.href = '/';
  }
}
