import { useRequestContact } from '../hooks/useRequestContact';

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
    </span>
  );
}
