import { signOut } from 'firebase/auth';
import { Ban } from 'lucide-react';
import { auth } from '../firebase';
import { accountState, type AccountRecord } from '../lib/accountStatus';

/**
 * Shown instead of the app to someone an admin suspended or whose account was closed
 * (src/lib/accountStatus.ts). The rules refuse their writes anyway; this explains why.
 */
export default function AccountBlockedScreen({ account }: { account: AccountRecord }) {
  const closed = accountState(account) === 'closed';
  return (
    <div className="min-h-[100dvh] bg-primary-bg flex items-center justify-center p-6">
      <div className="bg-white rounded-3xl border border-warm-gray max-w-md w-full p-8 text-center shadow-sm">
        <div className="w-14 h-14 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4">
          <Ban size={26} />
        </div>
        <h1 className="text-xl font-black text-rich-black mb-2">
          {closed ? 'This account has been closed' : 'Your account is suspended'}
        </h1>
        <p className="text-sm text-rich-black/70 mb-2">
          {closed
            ? 'Task Molly closed this account, so it can no longer be used.'
            : 'You can’t post requests, take jobs or send messages for now.'}
        </p>
        {!closed && account.suspendReason && (
          <p className="text-sm text-rich-black/80 bg-primary-bg rounded-xl px-4 py-3 mb-2">{account.suspendReason}</p>
        )}
        <p className="text-sm text-rich-black/70 mb-6">
          If you think this is a mistake, contact us at{' '}
          <a href="mailto:support.taskmolly254@gmail.com" className="font-semibold underline">support.taskmolly254@gmail.com</a>.
        </p>
        <button
          onClick={() => signOut(auth).then(() => window.location.assign('/'))}
          className="px-5 py-2.5 rounded-xl bg-rich-black text-white text-sm font-semibold"
        >
          Sign out
        </button>
      </div>
    </div>
  );
}
