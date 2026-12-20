/** Whether a provider is taking new requests. */
export default function OnlineSwitch({ online, onChange }: { online: boolean; onChange: (online: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={online}
      aria-label="Taking new requests"
      onClick={() => onChange(!online)}
      className={`flex items-center gap-2.5 h-11 text-sm font-semibold cursor-pointer ${online ? 'text-emerald-800' : 'text-rich-black/70'}`}
    >
      {online ? 'Online' : 'Offline'}
      <span className={`w-12 h-7 p-[3px] rounded-full transition-colors ${online ? 'bg-emerald-600' : 'bg-rich-black/40'}`}>
        <span className={`block w-[22px] h-[22px] rounded-full bg-white shadow-sm transition-transform ${online ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}
