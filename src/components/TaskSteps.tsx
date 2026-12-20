import { TASK_STEPS, stepsDone } from '../lib/clientTasks';

/** How far a confirmed job has got: Requested, Confirmed, Done, Signed off. */
export default function TaskSteps({ status }: { status: string }) {
  const done = stepsDone(status);
  return (
    <ol className="grid grid-cols-4 gap-1.5 mb-3" aria-label={`Progress: ${TASK_STEPS[done - 1]}`}>
      {TASK_STEPS.map((step, i) => (
        <li key={step} className={`border-t-4 pt-1.5 text-[11px] ${i < done ? 'border-accent-gold text-rich-black font-semibold' : 'border-warm-gray text-rich-black/60'}`}>
          {step}
        </li>
      ))}
    </ol>
  );
}
