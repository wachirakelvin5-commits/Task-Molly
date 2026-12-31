// Photos that approved providers post to the Open Forum's video page (src/pages/BlogPage.tsx).
// Each post is forumPosts/<provider>_<1-30>: who posted, their trade and the words. The photo is a
// small JPEG in forumPosts/<id>/media/photo, loaded only as someone swipes near it: there is no
// paid file storage, and this keeps the free download allowance for the photos people actually see.
// Reading and saving them is in forumPostStore.ts. Keep the limits in step with /forumPosts in firestore.rules.
import { SERVICE_CATEGORIES } from './requestModel';

export const FORUM_POSTS = 'forumPosts';
export const MAX_FORUM_POSTS = 30; // per provider, so nobody can use up the free database storage
export const CAPTION_MAX_LENGTH = 300;

export interface ForumPost {
  id: string;
  providerId: string;
  name: string;
  /** Web address of their profile picture, or ''. */
  avatar: string;
  trade: string;
  caption: string;
  timestamp: Date | null;
}

/** The lowest unused post number for a provider, or null when they have all 30. */
export function nextForumSlot(providerId: string, ids: string[]): number | null {
  for (let n = 1; n <= MAX_FORUM_POSTS; n++) if (!ids.includes(`${providerId}_${n}`)) return n;
  return null;
}

/** Only providers an admin has approved for at least one service can post. */
export function canPostToForum(user: { role?: string; services?: string[] } | null | undefined): boolean {
  return user?.role === 'tasker' && SERVICE_CATEGORIES.some((c) => (user.services || []).includes(c));
}

/** The record saved for a post (timestamp is the server time). */
export function buildForumPost<T>(p: { providerId: string; name: string; avatar: string; trade: string; caption: string }, timestamp: T) {
  return {
    providerId: p.providerId,
    name: p.name,
    avatar: p.avatar,
    trade: p.trade,
    caption: p.caption.trim().slice(0, CAPTION_MAX_LENGTH),
    timestamp,
  };
}
