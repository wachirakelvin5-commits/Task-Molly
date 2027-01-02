import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { CONTACT_PATH, splitContact, type RequestContact } from './requestContact';
import { SERVICE_CATEGORIES, getServiceCategory } from './requestModel';
import { noShowComplaint } from './noShow';
import { TAILORING_CATEGORY, isHandover, isValidFittingAt } from './tailoring';

export * from './requestModel';

export interface NewServiceRequest {
  serviceType: string;
  description?: string;
  location?: string;
  urgency?: string;
  clientName?: string;
  clientPhone?: string;
  [extra: string]: any;
}

/**
 * Creates a pending request owned by `clientId`. Returns the new document id.
 * Every provider can read the request, so the phone number and exact address are saved beside it in
 * a private record (see requestContact.ts). Both are saved, or neither.
 *
 * `replaces` is the open request this one is an edited copy of. It is removed in the same save, so
 * the edit fails as a whole if a provider accepted it meanwhile. (A copy, because the rules only
 * let a client change the description of a posted request.)
 *
 * `missedJob` is a job whose provider never turned up. In the same save it is cancelled and reported
 * to the admins, and the new request is never offered to that provider. The old job is kept, so the
 * admins can still read its chat.
 */
export async function createServiceRequest(
  clientId: string,
  request: NewServiceRequest,
  replaces?: { id: string; taskNumber?: unknown; rejectedProviderIds?: unknown },
  missedJob?: Record<string, any>
): Promise<string> {
  const { contact, record: base } = prepareRequest(clientId, request, await profilePhone(clientId));
  const record = {
    ...base,
    // An edited request keeps its number, and isn't offered again to pros the client turned down.
    ...(typeof replaces?.taskNumber === 'number' ? { taskNumber: replaces.taskNumber } : {}),
    ...(Array.isArray(replaces?.rejectedProviderIds) ? { rejectedProviderIds: replaces.rejectedProviderIds } : {}),
    ...(missedJob ? { rejectedProviderIds: [...new Set([...(missedJob.rejectedProviderIds || []), missedJob.providerId])] } : {}),
  };
  const save = async (privateDetails: RequestContact | null) => {
    const batch = writeBatch(db);
    const ref = doc(collection(db, 'serviceRequests'));
    batch.set(ref, record);
    if (privateDetails) batch.set(doc(db, 'serviceRequests', ref.id, ...CONTACT_PATH), privateDetails);
    if (replaces) batch.delete(doc(db, 'serviceRequests', replaces.id));
    if (missedJob) {
      batch.update(doc(db, 'serviceRequests', missedJob.id), CANCELLED());
      batch.set(doc(collection(db, 'complaints')), { ...noShowComplaint(missedJob, clientId), timestamp: serverTimestamp() });
    }
    await batch.commit();
    return ref.id;
  };
  return withoutGpsIfRefused(!!contact?.gps, (drop) => save(drop ? withoutGps(contact) : contact));
}

/**
 * Creates several pending requests from one form ("Build Your Own Requests"), in one save: all of
 * them are posted or none is, so trying again never posts one twice. Returns the new ids.
 */
export async function createServiceRequests(clientId: string, requests: NewServiceRequest[]): Promise<string[]> {
  const phone = await profilePhone(clientId);
  const prepared = requests.map((request) => prepareRequest(clientId, request, phone));
  return withoutGpsIfRefused(prepared.some((p) => p.contact?.gps), async (drop) => {
    const batch = writeBatch(db);
    const ids = prepared.map(({ contact, record }) => {
      const ref = doc(collection(db, 'serviceRequests'));
      batch.set(ref, record);
      const details = drop ? withoutGps(contact) : contact;
      if (details) batch.set(doc(db, 'serviceRequests', ref.id, ...CONTACT_PATH), details);
      return ref.id;
    });
    await batch.commit();
    return ids;
  });
}

// The rules are published separately from the site. If the live ones don't take a GPS point yet,
// post without it: the typed address still says where to go.
async function withoutGpsIfRefused<T>(hasGps: boolean, save: (dropGps: boolean) => Promise<T>): Promise<T> {
  try {
    return await save(false);
  } catch (err) {
    if (!hasGps || (err as { code?: string })?.code !== 'permission-denied') throw err;
    return save(true);
  }
}

function withoutGps(contact: RequestContact | null): RequestContact | null {
  if (!contact) return null;
  const { gps: _gps, ...rest } = contact;
  return rest;
}

/** The number on their profile, which every account has (AddPhonePrompt.tsx); the forms don't ask for one. */
function profilePhone(clientId: string): Promise<string> {
  return getDoc(doc(db, 'users', clientId)).then((d) => String(d.data()?.phone || ''), () => '');
}

/** The public request and the private contact record, as they are saved. */
function prepareRequest(clientId: string, request: NewServiceRequest, phone: string) {
  const { contact, publicFields } = splitContact(phone ? { ...request, clientPhone: phone } : request);
  // Job prices are between the client and the provider: drop any that an older saved form still carries.
  const { budget: _b, clientPrice: _c, providerPrice: _p, location, description, ...rest } = publicFields;

  // Drop undefined values (Firestore rejects them) and fields the rules reserve for later stages.
  const extras = Object.fromEntries(
    Object.entries(rest).filter(([key, value]) =>
      value !== undefined && !['status', 'providerId', 'providerName', 'clientId', 'id', 'readyBy', 'fittingAt', 'handoverConfirmedAt'].includes(key)
    )
  );

  // Forms that know the category (e.g. the service catalogue) pass it; otherwise derive it from the name.
  const serviceCategory = (SERVICE_CATEGORIES as readonly string[]).includes(request.serviceCategory)
    ? request.serviceCategory
    : getServiceCategory(request.serviceType);
  // Tailoring requests must say how the garments travel (the rules check); others must not.
  // A typed "Other" task can land in tailoring without one, so default to drop-off.
  if (serviceCategory === TAILORING_CATEGORY) {
    if (!isHandover(extras.handover)) extras.handover = 'drop_off';
  } else {
    delete extras.handover;
  }

  const record = {
    ...extras,
    clientId,
    serviceType: request.serviceType.slice(0, 100),
    serviceCategory,
    description: (description || '').slice(0, 2000),
    location: (location || 'Nairobi').slice(0, 200),
    status: 'pending',
    createdAt: serverTimestamp(),
    postedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  return { contact, record };
}

const CANCELLED = () => ({ status: 'cancelled', cancelledAt: serverTimestamp(), providerPhone: deleteField(), updatedAt: serverTimestamp() });

function update(requestId: string, fields: Record<string, any>) {
  return updateDoc(doc(db, 'serviceRequests', requestId), { ...fields, updatedAt: serverTimestamp() });
}

// ---- Provider actions ----

/**
 * The provider takes an open request, and it is theirs straight away: nobody has to confirm them.
 * They agree the price with the client between themselves.
 * Tailoring requests also need the date the garments will be ready (YYYY-MM-DD).
 */
export async function acceptRequest(
  requestId: string,
  provider: { uid: string; displayName?: string },
  readyBy?: string
) {
  // The number on their profile, read fresh because the rules check it matches. The client sees it while the job is on.
  const phone = String((await getDoc(doc(db, 'users', provider.uid))).data()?.phone || '');
  return update(requestId, {
    status: 'assigned',
    providerId: provider.uid,
    providerName: (provider.displayName || 'Service Provider').slice(0, 100),
    acceptedAt: serverTimestamp(),
    ...(phone && phone.length <= 40 ? { providerPhone: phone } : {}),
    // Clears a price left by an older version of the app.
    clientPrice: deleteField(),
    providerPrice: deleteField(),
    ...(readyBy ? { readyBy } : {}),
  });
}

/** Only for requests accepted in an older version of the app that the client hasn't confirmed yet: accepting is now final. */
export function withdrawAcceptance(requestId: string) {
  return update(requestId, {
    status: 'pending',
    providerId: deleteField(),
    providerName: deleteField(),
    acceptedAt: deleteField(),
    clientPrice: deleteField(),
    providerPrice: deleteField(),
    readyBy: deleteField(),
  });
}

export function startJob(requestId: string) {
  return update(requestId, { status: 'in-progress', startedAt: serverTimestamp() });
}

export function markJobComplete(requestId: string) {
  return update(requestId, { status: 'awaiting-confirmation', providerCompletedAt: serverTimestamp() });
}

/** Marks a job complete. One that went in progress by itself at its start time (jobStart.ts) is saved as started first. */
export async function finishJob(requestId: string, status: string) {
  if (status === 'assigned') await startJob(requestId);
  await markJobComplete(requestId);
}

/** Tailoring: the tailor books (or moves) a fitting while the work is in progress. `fittingAt` is YYYY-MM-DDTHH:MM. */
export function bookFitting(requestId: string, fittingAt: string) {
  if (!isValidFittingAt(fittingAt)) return Promise.reject(new Error('Choose a date and time for the fitting'));
  return update(requestId, { fittingAt });
}

// ---- Client actions ----

/** Only for requests accepted in an older version of the app, which waited for the client to confirm. */
export function confirmProvider(requestId: string) {
  return update(requestId, { status: 'assigned', confirmedAt: serverTimestamp() });
}

/** Only for requests accepted in an older version of the app: the client turns the pro down. It is offered to the others again for a fresh 3 hours, never to this one. */
export function rejectProvider(requestId: string, providerId: string) {
  return update(requestId, {
    status: 'pending',
    postedAt: serverTimestamp(),
    confirmedAt: deleteField(),
    providerPhone: deleteField(),
    providerId: deleteField(),
    providerName: deleteField(),
    acceptedAt: deleteField(),
    clientPrice: deleteField(),
    providerPrice: deleteField(),
    readyBy: deleteField(),
    rejectedProviderIds: arrayUnion(providerId),
  });
}

/** Tailoring: the client confirms they handed the garments to the tailor (once, after the tailor receives them). */
export function confirmHandover(requestId: string) {
  return update(requestId, { handoverConfirmedAt: serverTimestamp() });
}

/** Also closes a job whose day has passed when the provider never marked it complete. */
export function confirmCompletion(requestId: string) {
  return update(requestId, { status: 'completed', completedAt: serverTimestamp(), providerPhone: deleteField() });
}

export function reportIssue(requestId: string) {
  return update(requestId, { issueReportedAt: serverTimestamp() });
}

export function cancelRequest(requestId: string) {
  return updateDoc(doc(db, 'serviceRequests', requestId), CANCELLED());
}

/** Offers a request no pro took to providers again, for another 3 hours. */
export function repostRequest(requestId: string) {
  return update(requestId, { postedAt: serverTimestamp() });
}
