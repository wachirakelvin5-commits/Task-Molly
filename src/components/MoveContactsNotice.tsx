import { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { deleteField, doc, writeBatch } from 'firebase/firestore';
import { toast } from 'sonner';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CONTACT_FIELDS, CONTACT_PATH, splitContact } from '../lib/requestContact';

// Two writes per request, and Firestore takes at most 500 writes at once.
const PER_BATCH = 200;

/**
 * For admins: moves phone numbers and exact addresses off requests saved before they had a private
 * record. Disappears once there are none left. Safe to run again if it stops part way.
 */
export default function MoveContactsNotice({ requests }: { requests: { id: string; data: Record<string, any> }[] }) {
  const [moving, setMoving] = useState(false);
  if (requests.length === 0) return null;

  const move = async () => {
    setMoving(true);
    let moved = 0;
    try {
      for (let i = 0; i < requests.length; i += PER_BATCH) {
        const group = requests.slice(i, i + PER_BATCH);
        const batch = writeBatch(db);
        for (const { id, data } of group) {
          const ref = doc(db, 'serviceRequests', id);
          const { contact, publicFields } = splitContact(data);
          // Saved together, so the details are never removed without being kept.
          if (contact) batch.set(doc(db, 'serviceRequests', id, ...CONTACT_PATH), contact);
          batch.update(ref, {
            ...Object.fromEntries(CONTACT_FIELDS.filter((field) => field in data).map((field) => [field, deleteField()])),
            location: publicFields.location ?? 'Nairobi',
            ...(publicFields.neighborhood === undefined ? {} : { neighborhood: publicFields.neighborhood }),
          });
        }
        await batch.commit();
        moved += group.length;
      }
      toast.success(`Contact details on ${moved} ${moved === 1 ? 'request are' : 'requests are'} now private.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'serviceRequests');
      toast.error(`Moved ${moved} of ${requests.length}. Nothing was lost. Check that the new Firestore rules are published, then try again.`);
    } finally {
      setMoving(false);
    }
  };

  return (
    <section aria-label="Client contact details" className="mb-6 bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <LockKeyhole size={20} className="text-amber-700 shrink-0" />
      <p className="flex-1 text-sm text-rich-black/80">
        <b className="text-rich-black">{requests.length} older {requests.length === 1 ? 'request still has' : 'requests still have'} the client's phone number or exact address on it.</b>{' '}
        Make them private so only the client, their confirmed provider and admins can see them.
      </p>
      <button
        onClick={move}
        disabled={moving}
        className="shrink-0 h-10 px-4 rounded-xl bg-rich-black hover:bg-black text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
      >
        {moving ? 'Making private…' : 'Make private'}
      </button>
    </section>
  );
}
