import { signOut } from 'firebase/auth';
import { auth } from '../firebase';

/** Signs the person out and reloads on the public landing page, so nothing of theirs stays on screen. */
export async function signOutUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (err) {
    console.error('Logout error:', err);
  } finally {
    window.location.href = '/';
  }
}
