// Reads and saves providers' Open Forum photos (see forumPosts.ts for how they are stored).
import {
  collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { FORUM_POSTS, ForumPost, buildForumPost, nextForumSlot } from './forumPosts';
import { PROVIDER_PROFILES, syncProviderProfile } from './providerProfile';
import { toDate } from './requestModel';

const FEED_LIMIT = 20;

/** The newest posts, loaded once (not live) to keep database reads low. */
export async function loadForumPosts(max = FEED_LIMIT): Promise<ForumPost[]> {
  const snap = await getDocs(query(collection(db, FORUM_POSTS), orderBy('timestamp', 'desc'), limit(max)));
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      providerId: String(data.providerId || ''),
      name: String(data.name || 'Provider'),
      avatar: String(data.avatar || ''),
      trade: String(data.trade || ''),
      caption: String(data.caption || ''),
      timestamp: toDate(data.timestamp),
    };
  });
}

const photos = new Map<string, Promise<string>>();

/** A post's photo, read once while the app is open. '' when there is none. */
export function loadForumPhoto(post: ForumPost): Promise<string> {
  const key = `${post.id}@${post.timestamp?.getTime()}`; // a post number can be used again after a removal
  const known = photos.get(key);
  if (known) return known;
  const loading = getDoc(doc(db, FORUM_POSTS, post.id, 'media', 'photo')).then((s) => String(s.data()?.data || ''));
  photos.set(key, loading);
  loading.catch(() => photos.delete(key)); // Try again next time it is shown.
  return loading;
}

export class ForumFullError extends Error {}

/** Posts a photo (a JPEG from shrinkPhoto) with the provider's public name and picture. */
export async function postForumPhoto(uid: string, photo: string, caption: string): Promise<void> {
  await syncProviderProfile(uid);
  const profile = (await getDoc(doc(db, PROVIDER_PROFILES, uid))).data();
  const mine = await getDocs(query(collection(db, FORUM_POSTS), where('providerId', '==', uid)));
  const slot = nextForumSlot(uid, mine.docs.map((d) => d.id));
  if (!slot) throw new ForumFullError();

  const ref = doc(db, FORUM_POSTS, `${uid}_${slot}`);
  const batch = writeBatch(db);
  batch.set(ref, buildForumPost({
    providerId: uid,
    name: String(profile?.name || ''),
    avatar: String(profile?.photo || ''),
    trade: String(profile?.services?.[0] || ''),
    caption,
  }, serverTimestamp()));
  batch.set(doc(ref, 'media', 'photo'), { data: photo });
  await batch.commit();
}

/** Removes a post and its photo. Allowed for the provider who posted it and for admins. */
export async function removeForumPost(id: string): Promise<void> {
  const ref = doc(db, FORUM_POSTS, id);
  const batch = writeBatch(db);
  batch.delete(doc(ref, 'media', 'photo'));
  batch.delete(ref);
  await batch.commit();
}
