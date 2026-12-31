import { Navigation, Phone } from 'lucide-react';
import type { RequestContact } from '../lib/requestContact';
import { directionsUrl, isGpsPoint } from '../lib/gpsPoint';

/** A phone number to tap and call from the person's own phone. */
export function PhoneLink({ number }: { number: string }) {
  return (
    <a href={`tel:${number.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-1.5 min-w-0 font-bold text-rich-black">
      <Phone size={14} className="text-accent-gold shrink-0" />
      <span className="truncate underline underline-offset-2">{number}</span>
    </a>
  );
}

/** For the provider who took the request: one line to call the client and get directions to them. */
export default function ClientContactLine({ contact }: { contact: RequestContact | null }) {
  const hasPoint = isGpsPoint(contact?.gps);
  if (!contact?.clientPhone && !hasPoint) return null;
  return (
    <div className="flex items-center justify-between gap-2 min-w-0" data-testid="client-contact">
      {contact?.clientPhone && <PhoneLink number={contact.clientPhone} />}
      {isGpsPoint(contact?.gps) && (
        <a
          href={directionsUrl(contact.gps)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-full bg-rich-black text-white text-[10px] font-bold"
        >
          <Navigation size={11} /> Open in Google Maps
        </a>
      )}
    </div>
  );
}
