import { Navigation } from 'lucide-react';
import { useRequestContact } from '../hooks/useRequestContact';
import { directionsUrl, isGpsPoint } from '../lib/gpsPoint';

/** For the confirmed provider: how to reach the client and where to go. */
export default function ClientContactLine({ request }: { request: Record<string, any> }) {
  const contact = useRequestContact(request);
  if (!contact) return null;
  return (
    <span className="block my-1.5">
      {contact.clientPhone && (
        <a href={`tel:${contact.clientPhone.replace(/[^+\d]/g, '')}`} className="font-bold text-rich-black underline underline-offset-2">{contact.clientPhone}</a>
      )}
      {contact.address && <span className="block break-words">{contact.address}</span>}
      {isGpsPoint(contact.gps) && (
        <a
          href={directionsUrl(contact.gps)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rich-black text-white text-xs font-bold"
        >
          <Navigation size={13} /> Open in Google Maps
        </a>
      )}
    </span>
  );
}
