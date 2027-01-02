// Deleting Open Forum posts for good. Only admins may (firestore.rules), so this runs on the admin site.
import { collection, deleteDoc, doc, getDocs, limit, query, Timestamp, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { KEEP_HIDDEN_MS } from './randomPosts';

const CHUNK = 400; // a batch holds at most 500 writes

/** Deletes a post and its comments. Comments go first, so none are left behind if it stops halfway. */
export async function deleteForumPost(postId: string): Promise<void> {
  for (;;) {
    const comments = await getDocs(query(collection(db, 'forum', postId, 'comments'), limit(CHUNK)));
    if (comments.empty) break;
    const batch = writeBatch(db);
    comments.docs.forEach((c) => batch.delete(c.ref));
    await batch.commit();
    if (comments.size < CHUNK) break;
  }
  await deleteDoc(doc(db, 'forum', postId));
}

/** Deletes posts whose 7 hidden days are over. Returns how many went. */
export async function deleteOldForumPosts(now = Date.now()): Promise<number> {
  const old = await getDocs(
    query(collection(db, 'forum'), where('timestamp', '<', Timestamp.fromMillis(now - KEEP_HIDDEN_MS)), limit(200)),
  );
  for (const post of old.docs) await deleteForumPost(post.id);
  return old.size;
}
