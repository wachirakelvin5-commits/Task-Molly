import { Lock } from 'lucide-react';
import HelpOrLogOut from './HelpOrLogOut';
import { HELD_MESSAGE, type Side } from '../lib/serviceCharge';

/** Above the job card someone has to finish before they can use the rest of the app. */
export default function HeldNotice({ side }: { side: Side }) {
  return (
    <div role="alert" className="shrink-0 flex items-center gap-2 px-4 py-2 bg-red-50 border-b border-red-200 text-[11px] text-red-800">
      <Lock size={13} className="shrink-0" />
      <span className="flex-1 font-bold">{HELD_MESSAGE[side]}</span>
      <HelpOrLogOut />
    </div>
  );
}
