import { useEffect, useState } from 'react';
import type { ForumPost } from '../lib/forumPosts';
import { loadForumPhoto } from '../lib/forumPostStore';

/** A forum post's photo. `load` holds the download back until the post is near the screen. */
export default function ForumPhoto({ post, load = true, className }: { post: ForumPost; load?: boolean; className?: string }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!load) return;
    let stale = false;
    setFailed(false);
    loadForumPhoto(post)
      .then((data) => !stale && (data ? setSrc(data) : setFailed(true)))
      .catch(() => !stale && setFailed(true));
    return () => { stale = true; };
  }, [post.id, post.timestamp?.getTime(), load]);

  if (src) return <img src={src} alt={post.caption || `Photo by ${post.name}`} className={className} />;
  return (
    <div className={`${className} flex items-center justify-center text-white/60 text-xs`}>
      {failed ? "This photo couldn't be loaded." : 'Loading photo…'}
    </div>
  );
}
