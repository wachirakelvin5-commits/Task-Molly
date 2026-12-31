import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { PAY_TO_NUMBER } from '../lib/serviceCharge';

/** The two ways out that stay open while someone is held on a job or a payment. */
export default function HelpOrLogOut() {
  return (
    <span className="whitespace-nowrap">
      <a href={`https://wa.me/254${PAY_TO_NUMBER.slice(1)}`} target="_blank" rel="noopener noreferrer" className="font-bold underline">Get help</a>
      {' · '}
      <button type="button" onClick={() => signOut(auth)} className="font-bold underline cursor-pointer">Log out</button>
    </span>
  );
}
