import { useState, useEffect, useLayoutEffect, useRef, type FormEvent } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { toast } from 'sonner';
import {
  collection, query, orderBy, limit, onSnapshot, getDocs, doc, setDoc, updateDoc,
  writeBatch, increment, serverTimestamp, where, Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { toDate } from '../lib/requestModel';
import { timeAgo } from '../../admin/src/timeAgo';
import {
  generateRandomId, randomIdFor, randomLabel, buildRandomPost, buildRandomComment,
  reactionChange, countOf, isExpired, Reaction, RANDOM_MAX_LENGTH, COMMENT_MAX_LENGTH, POST_LIFETIME_MS,
} from '../lib/randomPosts';
import ForumVideo from './ForumVideo';

// The "Open Forum" tab (formerly "Random"): anonymous posts. Nothing about the person posting is stored or shown.
// Open to everyone: no sign-in or sign-up needed to read, post, react or comment.
// This is the only part of the app that works without an account.
// The same chat shows on the website's card and in both dashboards (src/pages/BlogPage.tsx).
// Each post disappears, with its comments, 24 hours after it was posted.

interface RandomPost {
  id: string;
  randomId: string;
  content: string;
  likes: number;
  hates: number;
  commentCount: number;
  timestamp: Date | null;
}

interface RandomComment {
  id: string;
  content: string;
  timestamp: Date | null;
}

const FEED_LIMIT = 50;
const COMMENTS_LIMIT = 50;
const REACTIONS_KEY = 'taskmolly_random_reactions';

function loadReactions(): Record<string, Reaction> {
  try {
    return JSON.parse(localStorage.getItem(REACTIONS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveReactions(r: Record<string, Reaction>) {
  try {
    localStorage.setItem(REACTIONS_KEY, JSON.stringify(r));
  } catch {
    /* storage unavailable: reactions still count, they just aren't remembered */
  }
}

export default function RandomFeed() {
  const [posts, setPosts] = useState<RandomPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [reactions, setReactions] = useState<Record<string, Reaction>>(loadReactions);
  const [openComments, setOpenComments] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let stop = () => {};
    let worked = false;
    // The rules only hand out posts from the last day, so ask for exactly those.
    const listen = () => onSnapshot(
      query(
        collection(db, 'forum'),
        where('timestamp', '>', Timestamp.fromMillis(Date.now() - POST_LIFETIME_MS)),
        orderBy('timestamp', 'desc'),
        limit(FEED_LIMIT),
      ),
      (snapshot) => {
        worked = true;
        setNow(Date.now());
        setFailed(false);
        setPosts(
          snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              randomId: randomIdFor(d.id, data),
              content: String(data.content || ''),
              likes: countOf(data.likes),
              hates: countOf(data.hates),
              commentCount: countOf(data.commentCount),
              timestamp: toDate(data.timestamp),
            };
          }),
        );
        setLoading(false);
      },
      (error) => {
        // Left open for hours, the "last day" it asked for has passed: ask again once with the time now.
        if (worked) {
          worked = false;
          stop = listen();
          return;
        }
        setLoading(false);
        setFailed(true);
        handleFirestoreError(error, OperationType.LIST, 'forum');
      },
    );
    stop = listen();
    return () => stop();
  }, []);
  const shown = posts.filter((p) => !isExpired(p.timestamp, now));

  // Stay on the newest post as others arrive, unless the reader has scrolled up to older ones.
  const feedRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const trackBottom = () => {
    const el = feedRef.current;
    if (el) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  };
  const newestId = posts[0]?.id;
  useLayoutEffect(() => {
    const el = feedRef.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [newestId, loading]);

  const handlePost = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || posting) return;

    setPosting(true);
    // The Random's ID is its document id. The rules refuse to overwrite an existing
    // Random, so on the (very unlikely) chance an ID is taken, try a new one.
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const randomId = generateRandomId();
      try {
        await setDoc(doc(db, 'forum', randomId), buildRandomPost(randomId, text, serverTimestamp()));
        setDraft('');
        atBottom.current = true;
        feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight });
        toast.success(`Posted as ${randomLabel(randomId)}`);
        setPosting(false);
        return;
      } catch (error) {
        lastError = error;
      }
    }
    setPosting(false);
    handleFirestoreError(lastError, OperationType.CREATE, 'forum');
    toast.error('Could not post to the Open Forum. Please try again.');
  };

  const handleReact = async (post: RandomPost, tapped: Reaction) => {
    const previous = reactions[post.id] || null;
    const change = reactionChange(previous, tapped);

    const nextReactions = { ...reactions };
    if (change.next) nextReactions[post.id] = change.next;
    else delete nextReactions[post.id];
    setReactions(nextReactions);
    saveReactions(nextReactions);

    const update: Record<string, ReturnType<typeof increment>> = {};
    if (change.likes) update.likes = increment(change.likes);
    if (change.hates) update.hates = increment(change.hates);
    try {
      await updateDoc(doc(db, 'forum', post.id), update);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `forum/${post.id}`);
      setReactions(reactions);
      saveReactions(reactions);
      toast.error('Could not save your reaction.');
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-white overflow-hidden">
      <ForumVideo />
      <p className="shrink-0 text-center text-[11px] text-rich-black/55 px-3 pt-2.5 pb-1">Posts disappear 24 hours after they're posted</p>

      {/* Feed: oldest at the top, newest just above the text box */}
      <div ref={feedRef} onScroll={trackBottom} data-testid="forum-chat" className="flex-1 overflow-y-auto px-3 md:px-4 py-3 space-y-3 no-scrollbar min-h-0">
        {loading && <p className="text-center text-xs text-rich-black/40 py-10">Loading the Open Forum…</p>}
        {failed && (
          <p className="text-center text-xs text-rich-black/60 py-10">Could not load the Open Forum. Check that your phone's date and time are right, then open it again.</p>
        )}
        {!loading && !failed && shown.length === 0 && (
          <p className="text-center text-xs text-rich-black/40 py-10">No posts yet. Be the first to post.</p>
        )}
        {[...shown].reverse().map((post) => (
          <div key={post.id}>
            <RandomCard
              post={post}
              reaction={reactions[post.id] || null}
              onReact={(r) => handleReact(post, r)}
              commentsOpen={openComments === post.id}
              onToggleComments={() => setOpenComments(openComments === post.id ? null : post.id)}
            />
          </div>
        ))}
      </div>

      {/* New post: at the bottom, like a chat */}
      <form onSubmit={handlePost} className="p-3 md:p-4 border-t border-warm-gray/50 shrink-0 space-y-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, RANDOM_MAX_LENGTH))}
          placeholder="Share with the Open Forum. Posts get their own ID, never your name."
          rows={2}
          className="w-full resize-none bg-primary-bg/70 focus:bg-white border border-warm-gray/60 focus:border-accent-gold rounded-2xl px-3.5 py-2.5 text-xs text-rich-black placeholder:text-rich-black/40 focus:outline-none transition-all"
        />
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-rich-black/40">{draft.length}/{RANDOM_MAX_LENGTH}</span>
          <button
            type="submit"
            disabled={!draft.trim() || posting}
            className="px-4 py-1.5 rounded-full bg-accent-gold text-white text-xs font-bold disabled:opacity-40 hover:bg-accent-gold/90 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Send size={12} />
            {posting ? 'Posting…' : 'Post'}
          </button>
        </div>
      </form>
    </div>
  );
}

function RandomCard({
  post, reaction, onReact, commentsOpen, onToggleComments,
}: {
  post: RandomPost;
  reaction: Reaction | null;
  onReact: (r: Reaction) => void;
  commentsOpen: boolean;
  onToggleComments: () => void;
}) {
  const reactButton = (kind: Reaction, emoji: string, count: number, label: string) => {
    const active = reaction === kind;
    return (
      <button
        type="button"
        onClick={() => onReact(kind)}
        aria-pressed={active}
        title={label}
        className={`flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-all cursor-pointer active:scale-95 ${
          active
            ? 'bg-accent-gold/15 border-accent-gold text-rich-black'
            : 'bg-white border-warm-gray/60 text-rich-black/60 hover:border-accent-gold/60'
        }`}
      >
        <span aria-hidden className="text-sm leading-none">{emoji}</span>
        <span className="tabular-nums">{count}</span>
        <span className="sr-only">{label}</span>
      </button>
    );
  };

  return (
    <div className="p-3 rounded-2xl border border-warm-gray/40 bg-primary-bg/40">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-accent-gold/10 text-accent-gold border border-accent-gold/25">
          {randomLabel(post.randomId)}
        </span>
        <span className="text-[9px] text-rich-black/40">{timeAgo(post.timestamp)}</span>
      </div>

      <p className="text-xs leading-relaxed text-rich-black/85 break-words whitespace-pre-line">{post.content}</p>

      <div className="mt-2.5 flex items-center gap-2">
        {reactButton('like', '👍', post.likes, 'Like')}
        {reactButton('hate', '👎', post.hates, 'Hate')}
        <button
          type="button"
          onClick={onToggleComments}
          aria-expanded={commentsOpen}
          className={`ml-auto flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
            commentsOpen ? 'text-accent-gold' : 'text-rich-black/50 hover:text-accent-gold'
          }`}
        >
          <MessageCircle size={13} />
          <span className="tabular-nums">{post.commentCount}</span>
          <span>{post.commentCount === 1 ? 'comment' : 'comments'}</span>
        </button>
      </div>

      {commentsOpen && <RandomComments postId={post.id} />}
    </div>
  );
}

// Comments load once when opened (not live) to keep database reads low.
function RandomComments({ postId }: { postId: string }) {
  const [comments, setComments] = useState<RandomComment[] | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  // The newest post sits at the bottom, so bring its comments into view when they open.
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (comments) boxRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [comments === null]);

  useEffect(() => {
    let cancelled = false;
    const q = query(collection(db, 'forum', postId, 'comments'), orderBy('timestamp', 'asc'), limit(COMMENTS_LIMIT));
    getDocs(q)
      .then((snap) => {
        if (cancelled) return;
        setComments(snap.docs.map((d) => ({
          id: d.id,
          content: String(d.data().content || ''),
          timestamp: toDate(d.data().timestamp),
        })));
      })
      .catch((error) => {
        if (cancelled) return;
        setComments([]);
        handleFirestoreError(error, OperationType.LIST, `forum/${postId}/comments`);
      });
    return () => { cancelled = true; };
  }, [postId]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    const commentRef = doc(collection(db, 'forum', postId, 'comments'));
    const batch = writeBatch(db);
    batch.set(commentRef, buildRandomComment(text, serverTimestamp()));
    batch.update(doc(db, 'forum', postId), { commentCount: increment(1) });
    try {
      await batch.commit();
      setComments((prev) => [...(prev || []), { id: commentRef.id, content: text, timestamp: new Date() }]);
      setDraft('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `forum/${postId}/comments`);
      toast.error('Could not post your comment.');
    }
    setSending(false);
  };

  return (
    <div ref={boxRef} className="mt-3 pt-3 border-t border-warm-gray/40 space-y-2">
      {comments === null && <p className="text-[11px] text-rich-black/40">Loading comments…</p>}
      {comments && comments.length === 0 && (
        <p className="text-[11px] text-rich-black/40">No comments yet.</p>
      )}
      {comments?.map((c) => (
        <div key={c.id} className="bg-white rounded-xl px-3 py-2 border border-warm-gray/30">
          <p className="text-[11px] leading-snug text-rich-black/80 break-words whitespace-pre-line">{c.content}</p>
          <p className="text-[9px] text-rich-black/35 mt-0.5">{timeAgo(c.timestamp)}</p>
        </div>
      ))}

      <form onSubmit={handleSend} className="flex items-center gap-2 pt-1">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, COMMENT_MAX_LENGTH))}
          placeholder="Add a comment…"
          className="flex-1 bg-white border border-warm-gray/60 focus:border-accent-gold rounded-full px-3.5 py-1.5 text-xs text-rich-black placeholder:text-rich-black/40 focus:outline-none transition-all"
        />
        <button
          type="submit"
          disabled={!draft.trim() || sending}
          className="px-3 py-1.5 rounded-full text-xs font-bold text-accent-gold disabled:opacity-30 transition-all cursor-pointer shrink-0 flex items-center gap-1 active:scale-95"
        >
          <span>Send</span>
          <Send size={11} />
        </button>
      </form>
    </div>
  );
}
