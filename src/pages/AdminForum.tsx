import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { toast } from 'sonner';
import {
  collection, doc, getDocs, increment, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { timeAgo } from '../../admin/src/timeAgo';
import { toDate } from '../lib/requestModel';
import { countOf, daysUntilDeleted, isExpired, randomIdFor, randomLabel } from '../lib/randomPosts';
import { deleteForumPost } from '../lib/forumCleanup';
import { buildForumVideo, FORUM_VIDEO_PATH, readForumVideo, VIDEO_TITLE_MAX, youtubeIdFrom } from '../lib/forumVideo';

// Admin site → Open Forum: post Task Molly's video, and remove posts or comments early.
// Posts past their 24 hours show here as hidden until they are deleted (src/lib/forumCleanup.ts).

interface Item { id: string; content: string; timestamp: Date | null }
interface Post extends Item { label: string; likes: number; hates: number; comments: number }

const RULES_HINT = 'If this keeps happening, check that the newest Firebase rules are published.';
const removeButton = 'px-3 py-1.5 rounded-lg border border-rich-black text-xs font-bold text-rich-black hover:bg-rich-black hover:text-accent-gold disabled:opacity-40 cursor-pointer';

export default function AdminForum() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [video, setVideo] = useState<ReturnType<typeof readForumVideo>>(null);
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [posting, setPosting] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(
    () => onSnapshot(
      query(collection(db, 'forum'), orderBy('timestamp', 'desc'), limit(200)),
      (snap) => setPosts(snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id, label: randomLabel(randomIdFor(d.id, data)), content: String(data.content || ''), timestamp: toDate(data.timestamp),
          likes: countOf(data.likes), hates: countOf(data.hates), comments: countOf(data.commentCount),
        };
      })),
      (error) => { setFailed(true); handleFirestoreError(error, OperationType.LIST, 'forum'); },
    ),
    [],
  );

  useEffect(
    () => onSnapshot(
      doc(db, ...FORUM_VIDEO_PATH),
      (snap) => setVideo(readForumVideo(snap.data())),
      (error) => handleFirestoreError(error, OperationType.GET, FORUM_VIDEO_PATH.join('/')),
    ),
    [],
  );

  const postVideo = async (e: FormEvent) => {
    e.preventDefault();
    const id = youtubeIdFrom(link);
    if (!id) { toast.error('Please paste a YouTube video link'); return; }
    if (!title.trim()) { toast.error('Please enter a video title'); return; }
    setPosting(true);
    try {
      await setDoc(doc(db, ...FORUM_VIDEO_PATH), buildForumVideo(id, title, serverTimestamp()));
      setLink('');
      setTitle('');
      toast.success('Video posted to the Open Forum');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, FORUM_VIDEO_PATH.join('/'));
      toast.error(`Could not post the video. ${RULES_HINT}`);
    }
    setPosting(false);
  };

  const removePost = async (post: Post) => {
    if (!window.confirm('Remove this post and its comments for good? No copy is kept, so take a screenshot first if you need proof.')) return;
    setRemoving(post.id);
    try {
      await deleteForumPost(post.id);
      toast.success('Post removed');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `forum/${post.id}`);
      toast.error(`Could not remove the post. ${RULES_HINT}`);
    }
    setRemoving(null);
  };

  return (
    <div className="min-h-[100dvh] bg-[#F0F2F5] py-6 md:py-10">
      <div className="max-w-3xl mx-auto px-4 md:px-8">
        <Link to="/admin-dashboard" className="inline-flex items-center gap-1 text-xs font-semibold text-rich-black/60 hover:text-rich-black mb-4">
          <ChevronLeft size={14} /> Dashboard
        </Link>
        <h1 className="text-2xl md:text-3xl font-black text-rich-black tracking-tight mb-5">Open Forum</h1>

        <form onSubmit={postVideo} className="bg-white border border-warm-gray rounded-2xl p-4 md:p-5 mb-6 space-y-3">
          <h2 className="text-sm font-black text-rich-black">This week's video</h2>
          <p className="text-xs text-rich-black/60" data-testid="current-video">
            {video ? <>Showing now: <a href={`https://www.youtube.com/watch?v=${video.youtubeId}`} target="_blank" rel="noreferrer" className="font-bold text-rich-black underline">{video.title}</a></> : 'No video is showing yet.'}
          </p>
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Paste a YouTube link" aria-label="YouTube link" className="w-full border border-warm-gray rounded-xl px-3.5 py-3 text-sm focus:outline-none focus:border-accent-gold" />
          <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, VIDEO_TITLE_MAX))} placeholder="Video title" aria-label="Video title" className="w-full border border-warm-gray rounded-xl px-3.5 py-3 text-sm focus:outline-none focus:border-accent-gold" />
          <button type="submit" disabled={posting} className="w-full py-3 rounded-xl bg-rich-black text-accent-gold text-sm font-black disabled:opacity-50 cursor-pointer">
            {posting ? 'Posting…' : 'Post video'}
          </button>
          <p className="text-xs text-rich-black/50">Stays up until you post the next one.</p>
        </form>

        <h2 className="text-sm font-black text-rich-black mb-3">Posts</h2>
        {failed && <p className="text-xs text-rich-black/60">Could not load the posts. Please refresh the page.</p>}
        {!failed && posts === null && <p className="text-xs text-rich-black/50">Loading posts…</p>}
        {posts?.length === 0 && <p className="text-xs text-rich-black/50">No posts right now.</p>}
        <div className="space-y-3">
          {posts?.map((post) => (
            <div key={post.id} data-testid="admin-post" className="bg-white border border-warm-gray rounded-2xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 text-[11px] text-rich-black/50">
                <span className="font-mono font-bold text-accent-gold">{post.label}</span>
                <span>{isExpired(post.timestamp, now) ? `Hidden · ${deletedIn(post.timestamp, now)}` : timeAgo(post.timestamp)}</span>
              </div>
              <p className="text-sm text-rich-black/85 break-words whitespace-pre-line">{post.content}</p>
              <div className="mt-3 flex items-center gap-3 text-xs text-rich-black/60">
                <span>👍 {post.likes}</span>
                <span>👎 {post.hates}</span>
                {post.comments > 0 && (
                  <button type="button" aria-expanded={open === post.id} onClick={() => setOpen(open === post.id ? null : post.id)} className="font-bold hover:text-rich-black cursor-pointer">
                    {post.comments} {post.comments === 1 ? 'comment' : 'comments'}
                  </button>
                )}
                <button type="button" disabled={removing === post.id} onClick={() => removePost(post)} className={`ml-auto ${removeButton}`}>Remove</button>
              </div>
              {open === post.id && <Comments postId={post.id} />}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function deletedIn(posted: Date | null, now: number): string {
  const days = daysUntilDeleted(posted, now);
  return days <= 0 ? 'about to be deleted' : `deleted in ${days} ${days === 1 ? 'day' : 'days'}`;
}

function Comments({ postId }: { postId: string }) {
  const [comments, setComments] = useState<Item[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDocs(query(collection(db, 'forum', postId, 'comments'), orderBy('timestamp', 'asc'), limit(200)))
      .then((snap) => {
        if (!cancelled) setComments(snap.docs.map((d) => ({ id: d.id, content: String(d.data().content || ''), timestamp: toDate(d.data().timestamp) })));
      })
      .catch((error) => {
        handleFirestoreError(error, OperationType.LIST, `forum/${postId}/comments`);
        toast.error('Could not load the comments.');
      });
    return () => { cancelled = true; };
  }, [postId]);

  const remove = async (id: string) => {
    if (!window.confirm('Remove this comment for good?')) return;
    const batch = writeBatch(db);
    batch.delete(doc(db, 'forum', postId, 'comments', id));
    batch.update(doc(db, 'forum', postId), { commentCount: increment(-1) });
    try {
      await batch.commit();
      setComments((prev) => prev && prev.filter((c) => c.id !== id));
      toast.success('Comment removed');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `forum/${postId}/comments/${id}`);
      toast.error(`Could not remove the comment. ${RULES_HINT}`);
    }
  };

  return (
    <div className="mt-3 pt-3 border-t border-warm-gray/60 space-y-2">
      {comments === null && <p className="text-xs text-rich-black/50">Loading comments…</p>}
      {comments?.map((c) => (
        <div key={c.id} className="flex items-center gap-3 bg-primary-bg rounded-xl px-3 py-2">
          <p className="flex-1 min-w-0 text-xs text-rich-black/80 break-words whitespace-pre-line">{c.content}</p>
          <button type="button" onClick={() => remove(c.id)} className={removeButton}>Remove</button>
        </div>
      ))}
    </div>
  );
}
