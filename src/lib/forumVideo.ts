// Task Molly's pinned video in the Open Forum: one record, forumVideo/current, which only admins
// can write (firestore.rules). The video itself stays on YouTube, so nothing is stored or paid for here.

export const FORUM_VIDEO_PATH = ['forumVideo', 'current'] as const;
export const VIDEO_TITLE_MAX = 100;

const ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11-character video ID from any usual YouTube link (watch, share, Shorts, live, embed), or null. */
export function youtubeIdFrom(link: string): string | null {
  const text = link.trim();
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  const parts = url.pathname.split('/').filter(Boolean);
  let id: string | null | undefined = null;
  if (host === 'youtu.be') id = parts[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = parts[0] === 'watch' ? url.searchParams.get('v')
      : ['shorts', 'live', 'embed'].includes(parts[0]) ? parts[1] : null;
  }
  return id && ID.test(id) ? id : null;
}

/** The record the admin site writes. Posting the next video replaces it. */
export function buildForumVideo<T>(youtubeId: string, title: string, postedAt: T) {
  return { youtubeId, title: title.trim().slice(0, VIDEO_TITLE_MAX), postedAt };
}

/** A stored record that is safe to show, or null. */
export function readForumVideo(data: Record<string, any> | undefined): { youtubeId: string; title: string } | null {
  if (!data || typeof data.youtubeId !== 'string' || !ID.test(data.youtubeId)) return null;
  return { youtubeId: data.youtubeId, title: String(data.title || '') };
}

export const thumbnailUrl = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
export const playerUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
