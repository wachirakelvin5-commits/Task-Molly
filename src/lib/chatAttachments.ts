// Photos and locations in task chat (src/components/TaskChat.tsx).
// A location is an ordinary message holding a Google Maps link. A photo is a small JPEG saved as
// serviceRequests/<id>/photos/<1-20>, beside the message that names it: there is no paid file
// storage, and a separate record means opening a chat doesn't download every photo again.
// Keep the limits in step with /photos in firestore.rules.
import { directionsUrl, type GpsPoint } from './gpsPoint';
import { compressImageFile } from './compressImage';

export const MAX_PHOTO_CHARS = 200_000; // about 145 KB
export const MAX_PHOTOS_PER_TASK = 20;
/** The message text that goes with a photo sent without words. */
export const PHOTO_TEXT = 'Photo';

const LOCATION_TEXT = 'My location:';
const LOCATION_RE = /^My location: (https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=-?\d{1,2}(?:\.\d{1,8})?,-?\d{1,3}(?:\.\d{1,8})?)$/;

export const locationMessage = (point: GpsPoint) => `${LOCATION_TEXT} ${directionsUrl(point)}`;

/** The map link when a message is a shared location, otherwise null. Only this exact kind of link is ever opened. */
export const locationLink = (text: string): string | null => text.match(LOCATION_RE)?.[1] ?? null;

/** The next free photo number ("1" to "20") for a task, or null when it has all 20. */
export function nextPhotoSlot(messages: { photo?: string }[]): string | null {
  const next = Math.max(0, ...messages.map((m) => Number(m.photo) || 0)) + 1;
  return next <= MAX_PHOTOS_PER_TASK ? String(next) : null;
}

/** Shrinks a picture until it fits. Redrawing it also drops hidden details, such as where it was taken. */
export async function shrinkPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Not a picture');
  for (const [size, quality] of [[1280, 0.7], [1024, 0.6], [800, 0.5], [600, 0.4]]) {
    const data = await compressImageFile(file, size, size, quality);
    if (data.startsWith('data:image/jpeg;base64,') && data.length <= MAX_PHOTO_CHARS) return data;
  }
  throw new Error('Picture too large');
}
