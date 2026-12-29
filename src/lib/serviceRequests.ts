import {
  arrayUnion,
  collection,
  deleteField,
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { CONTACT_PATH, splitContact, type RequestContact } from './requestContact';
import { SERVICE_CATEGORIES, getServiceCategory, isValidQuote } from './requestModel';
import { TAILORING_CATEGORY, isHandover, isValidFittingAt } from './tailoring';

export * from './requestModel';

export interface NewServiceRequest {
  serviceType: string;
  description?: string;
  budget?: number | string;
  location?: string;
  urgency?: string;
  clientName?: string;
  clientPhone?: string;
  [extra: string]: any;
}

function toNumber(value: any): number {
  if (typeof value === 'number') return isNaN(value) ? 0 : value;
  if (typeof value === 'string') {
    const n = Number(value.replace(/[^0-9.]/g, ''));
    return isNaN(n) ? 0 : n;
  }
  return 0;
}

/**
 * Creates a pending request owned by `clientId`. Returns the new document id.
 * Every provider can read the request, so the phone number and exact address are saved beside it in
 * a private record (see requestContact.ts). Both are saved, or neither.
 *
 * `replaces` is the open request this one is an edited copy of. It is removed in the same save, so
 * the edit fails as a whole if a provider accepted it meanwhile. (A copy, because the rules only
 * let a client change the description of a posted request.)
 */
export async function createServiceRequest(
  clientId: string,
  request: NewServiceRequest,
  replaces?: { id: string; taskNumber?: unknown; rejectedProviderIds?: unknown }
): Promise<string> {
  const { contact, publicFields } = splitContact(request);
  const { budget, clientPrice, providerPrice, location, description, ...rest } = publicFields;
  const budgetNum = toNumber(budget) || toNumber(clientPrice);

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
    // The client's budget is a guide only: the provider who accepts sets the price.
    budget: budgetNum,
    status: 'pending',
    createdAt: serverTimestamp(),
    postedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    // An edited request keeps its number, and isn't offered again to pros the client turned down.
    ...(typeof replaces?.taskNumber === 'number' ? { taskNumber: replaces.taskNumber } : {}),
    ...(Array.isArray(replaces?.rejectedProviderIds) ? { rejectedProviderIds: replaces.rejectedProviderIds } : {}),
  };
  const save = async (privateDetails: RequestContact | null) => {
    const batch = writeBatch(db);
    const ref = doc(collection(db, 'serviceRequests'));
    batch.set(ref, record);
    if (privateDetails) batch.set(doc(db, 'serviceRequests', ref.id, ...CONTACT_PATH), privateDetails);
    if (replaces) batch.delete(doc(db, 'serviceRequests', replaces.id));
    await batch.commit();
    return ref.id;
  };
  try {
    return await save(contact);
  } catch (err) {
    // The rules are published separately from the site. If the live ones don't take a GPS point yet,
    // post the request without it: the typed address still says where to go.
    if (!contact?.gps || (err as { code?: string })?.code !== 'permission-denied') throw err;
    const { gps: _gps, ...rest } = contact;
    return save(rest);
  }
}

function update(requestId: string, fields: Record<string, any>) {
  return updateDoc(doc(db, 'serviceRequests', requestId), { ...fields, updatedAt: serverTimestamp() });
}

// ---- Provider actions ----

/**
 * The provider takes an open request at their own price (whole shillings); the client then confirms them.
 * Tailoring requests also need the date the garments will be ready (YYYY-MM-DD).
 */
export function acceptRequest(
  requestId: string,
  provider: { uid: string; displayName?: string },
  priceKes: number,
  readyBy?: string
) {
  if (!isValidQuote(priceKes)) return Promise.reject(new Error('Enter a price in whole shillings'));
  return update(requestId, {
    status: 'accepted',
    providerId: provider.uid,
    providerName: (provider.displayName || 'Service Provider').slice(0, 100),
    acceptedAt: serverTimestamp(),
    clientPrice: priceKes,
    // The provider's take-home is worked out from the price (see providerTakeHome).
    providerPrice: deleteField(),
    ...(readyBy ? { readyBy } : {}),
  });
}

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

/** Tailoring: the tailor books (or moves) a fitting while the work is in progress. `fittingAt` is YYYY-MM-DDTHH:MM. */
export function bookFitting(requestId: string, fittingAt: string) {
  if (!isValidFittingAt(fittingAt)) return Promise.reject(new Error('Choose a date and time for the fitting'));
  return update(requestId, { fittingAt });
}

// ---- Client actions ----

export function confirmProvider(requestId: string) {
  return update(requestId, { status: 'assigned', confirmedAt: serverTimestamp() });
}

export function rejectProvider(requestId: string, providerId: string) {
  return update(requestId, {
    status: 'pending',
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

export function confirmCompletion(requestId: string) {
  return update(requestId, { status: 'completed', completedAt: serverTimestamp() });
}

export function reportIssue(requestId: string) {
  return update(requestId, { issueReportedAt: serverTimestamp() });
}

export function cancelRequest(requestId: string) {
  return update(requestId, { status: 'cancelled', cancelledAt: serverTimestamp() });
}

/** Offers a request no pro took to providers again, for another 3 hours. */
export function repostRequest(requestId: string) {
  return update(requestId, { postedAt: serverTimestamp() });
}
