import { Link } from 'react-router-dom';
import { useProviderContext } from './ProviderLayout';

const BUTTON = 'shrink-0 inline-flex items-center h-11 px-5 rounded-full bg-rich-black hover:bg-black text-white text-sm font-semibold transition-colors cursor-pointer';

/** Why there are no new requests to show, and what the provider can do about it. */
export default function NoRequests() {
  const { categories, online, setOnline, waitingCount } = useProviderContext();

  if (categories.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-rich-black/70 leading-relaxed">Activate a service to start getting requests. Our team checks your documents first.</p>
        <Link to="/provider-my-services" className={BUTTON}>Choose services</Link>
      </div>
    );
  }
  if (!online) {
    return (
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-rich-black/70 leading-relaxed">
          {waitingCount > 0
            ? `You're offline. ${waitingCount} ${waitingCount === 1 ? 'request is' : 'requests are'} waiting.`
            : "You're offline, so new requests are hidden."}
        </p>
        <button onClick={() => setOnline(true)} className={BUTTON}>Go online</button>
      </div>
    );
  }
  return <p className="text-sm text-rich-black/70 leading-relaxed">No open requests in {categories.join(', ')} right now. New ones appear here by themselves.</p>;
}
