import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import ForumPhoto from '../components/ForumPhoto';
import type { ForumPost } from '../lib/forumPosts';
import { loadForumPosts, removeForumPost } from '../lib/forumPostStore';

/** Admin site: the newest photos providers posted to the Open Forum, each with a Remove button. */
export default function AdminForumPosts() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<ForumPost[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    loadForumPosts(50).then(setPosts).catch((err) => {
      console.error('Could not load forum posts:', err);
      setFailed(true);
    });
  }, []);

  const remove = async (post: ForumPost) => {
    if (!window.confirm(`Remove this post by ${post.name}? This can't be undone.`)) return;
    setBusyId(post.id);
    try {
      await removeForumPost(post.id);
      setPosts((all) => (all || []).filter((p) => p.id !== post.id));
      toast.success('Post removed');
    } catch (err) {
      console.error('Could not remove the post:', err);
      toast.error('Could not remove the post');
    }
    setBusyId('');
  };

  return (
    <div className="min-h-[100dvh] bg-[#F0F2F5] p-4 md:p-8">
      <div className="max-w-5xl mx-auto">
        <button onClick={() => navigate('/admin-dashboard')} className="flex items-center gap-1 text-xs font-bold text-rich-black/60 hover:text-accent-gold mb-3 cursor-pointer">
          <ChevronLeft size={14} /> Dashboard
        </button>
        <h1 className="text-xl font-black text-rich-black">Forum photos</h1>
        <p className="text-xs text-rich-black/60 mt-1 mb-5">The newest 50 photos providers posted to the Open Forum. Removing one takes it down for everyone.</p>
        {failed && <p className="text-sm text-red-600">The posts couldn't be loaded. Refresh to try again.</p>}
        {!failed && !posts && <p className="text-sm text-rich-black/50">Loading…</p>}
        {posts?.length === 0 && <p className="text-sm text-rich-black/50">No photos posted yet.</p>}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {posts?.map((post) => (
            <div key={post.id} className="bg-white rounded-2xl border border-warm-gray overflow-hidden flex flex-col">
              <ForumPhoto post={post} className="w-full h-44 object-cover bg-rich-black" />
              <div className="p-3 flex flex-col gap-1 flex-1">
                <p className="text-xs font-bold truncate">{post.name}</p>
                <p className="text-[10px] text-rich-black/50">{post.trade} • {post.timestamp?.toLocaleDateString('en-GB')}</p>
                <p className="text-xs text-rich-black/80 break-words flex-1">{post.caption}</p>
                <button
                  onClick={() => remove(post)}
                  disabled={busyId === post.id}
                  className="mt-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
