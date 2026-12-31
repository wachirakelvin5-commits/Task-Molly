/**
 * Messages between a task's client and provider, stored under
 * serviceRequests/{requestId}/messages. firestore.rules lets only the two of them (and the
 * admins) read the thread, and only the two of them write, while the task is active.
 */
import { Timestamp, addDoc, collection, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { MAX_PHOTOS_PER_TASK, PHOTO_TEXT } from './chatAttachments';
import { toDate } from './requestModel';

export type ChatRole = 'client' | 'provider';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderRole: ChatRole | 'admin';
  senderName: string;
  text: string;
  /** The number of the photo sent with it (chatAttachments.ts). */
  photo?: string;
  /** null for a message still being sent. */
  timestamp: Date | null;
}

export const MAX_MESSAGE_LENGTH = 1000;

/** Statuses in which the two sides can still send messages (keep in sync with firestore.rules). */
export const CHAT_OPEN_STATUSES = ['accepted', 'assigned', 'in-progress', 'awaiting-confirmation'];

/** Which side of the task this user is on, or null if they're not part of it. */
export function chatRole(request: { clientId?: string; providerId?: string | null }, uid: string | null | undefined): ChatRole | null {
  if (!uid || !request.providerId) return null; // A thread starts once a provider has taken the task.
  if (request.clientId === uid) return 'client';
  if (request.providerId === uid) return 'provider';
  return null;
}

export function canSendMessages(request: { status?: string }): boolean {
  return CHAT_OPEN_STATUSES.includes(request.status || '');
}

export function normalizeMessage(id: string, data: Record<string, any>): ChatMessage {
  const role = data.senderRole === 'provider' || data.senderRole === 'admin' ? data.senderRole : 'client';
  return {
    id,
    senderId: String(data.senderId || ''),
    senderRole: role,
    senderName: String(data.senderName || (role === 'provider' ? 'Provider' : 'Client')),
    text: String(data.text || ''),
    ...(typeof data.photo === 'string' ? { photo: data.photo } : {}),
    timestamp: toDate(data.timestamp),
  };
}

/** True when an earlier provider was replaced: their chat with the client is hidden from the new one (firestore.rules). */
export function hidesEarlierChat(request: { rejectedProviderIds?: string[] }, role: ChatRole | undefined): boolean {
  return role === 'provider' && (request.rejectedProviderIds?.length ?? 0) > 0;
}

/**
 * Live list of a task's messages, oldest first. Returns the unsubscribe function.
 * `since` leaves out earlier messages; needed when hidesEarlierChat, as the rules refuse the full list.
 */
export function watchMessages(
  requestId: string,
  since: Timestamp | null,
  onMessages: (messages: ChatMessage[]) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    query(collection(db, 'serviceRequests', requestId, 'messages'), ...(since ? [where('timestamp', '>=', since)] : []), orderBy('timestamp', 'asc')),
    { includeMetadataChanges: false },
    (snap) => onMessages(snap.docs.map((d) => normalizeMessage(d.id, d.data({ serverTimestamps: 'estimate' })))),
    onError,
  );
}

export function sendMessage(
  requestId: string,
  sender: { uid: string; role: ChatRole; name: string },
  text: string,
) {
  const clean = text.trim().slice(0, MAX_MESSAGE_LENGTH);
  if (!clean) return Promise.resolve();
  return addDoc(collection(db, 'serviceRequests', requestId, 'messages'), {
    senderId: sender.uid,
    senderRole: sender.role,
    senderName: sender.name.slice(0, 100),
    text: clean,
    timestamp: serverTimestamp(),
  });
}

/** Sends a photo (a JPEG data URL from shrinkPhoto) with optional words. Both records are saved, or neither. */
export function sendPhoto(
  requestId: string,
  sender: { uid: string; role: ChatRole; name: string },
  photo: { slot: string; data: string },
  text = '',
): Promise<void> {
  const task = doc(db, 'serviceRequests', requestId);
  const batch = writeBatch(db);
  batch.set(doc(task, 'photos', photo.slot), { senderId: sender.uid, data: photo.data, timestamp: serverTimestamp() });
  batch.set(doc(collection(task, 'messages')), {
    senderId: sender.uid,
    senderRole: sender.role,
    senderName: sender.name.slice(0, 100),
    text: text.trim().slice(0, MAX_MESSAGE_LENGTH) || PHOTO_TEXT,
    photo: photo.slot,
    timestamp: serverTimestamp(),
  });
  return batch.commit();
}

/**
 * sendPhoto for a provider who can't see the earlier provider's photos: photo numbers are never
 * reused, so a taken one is refused and the next is tried. False when all of them are taken.
 */
export async function sendPhotoInFreeSlot(
  requestId: string,
  sender: { uid: string; role: ChatRole; name: string },
  photo: { slot: string; data: string },
  text = '',
): Promise<boolean> {
  for (let slot = Number(photo.slot); slot <= MAX_PHOTOS_PER_TASK; slot++) {
    try {
      await sendPhoto(requestId, sender, { ...photo, slot: String(slot) }, text);
      return true;
    } catch (err) {
      if ((err as { code?: string }).code !== 'permission-denied') throw err;
    }
  }
  return false;
}

// Photos never change, so each is downloaded once while the app is open.
const photos = new Map<string, Promise<string>>();

export function loadPhoto(requestId: string, slot: string): Promise<string> {
  const key = `${requestId}/${slot}`;
  const known = photos.get(key);
  if (known) return known;
  const loading = getDoc(doc(db, 'serviceRequests', requestId, 'photos', slot)).then((snap) => {
    const data = snap.data()?.data;
    if (typeof data !== 'string' || !data.startsWith('data:image/jpeg;base64,')) throw new Error('Photo not found');
    return data;
  });
  photos.set(key, loading);
  loading.catch(() => photos.delete(key)); // Try again next time it is shown.
  return loading;
}
