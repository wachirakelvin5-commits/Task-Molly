import { useState, type ChangeEvent } from 'react';
import { motion } from 'motion/react';
import { Camera, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { shrinkPhoto } from '../lib/chatAttachments';
import { CAPTION_MAX_LENGTH, MAX_FORUM_POSTS } from '../lib/forumPosts';
import { ForumFullError, postForumPhoto } from '../lib/forumPostStore';

const ROW = 'w-full flex items-center gap-3 p-2.5 bg-primary-bg hover:bg-accent-gold/5 border border-warm-gray/50 rounded-xl cursor-pointer focus-within:border-accent-gold';
const ICON = 'w-9 h-9 rounded-lg bg-white flex items-center justify-center border border-warm-gray text-accent-gold shadow-sm shrink-0';

/** The provider's "+ Post" panel. It covers only the lower part, so the forum stays in view and can be swiped. */
export default function ForumPostSheet({ uid, onClose, onPosted }: { uid: string; onClose: () => void; onPosted: () => void }) {
  const [photo, setPhoto] = useState('');
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same picture can be chosen again
    if (!file) return;
    setBusy(true);
    try {
      setPhoto(await shrinkPhoto(file));
    } catch {
      toast.error("That file couldn't be used. Please choose a photo.");
    } finally {
      setBusy(false);
    }
  };

  const post = async () => {
    setBusy(true);
    try {
      await postForumPhoto(uid, photo, caption);
      toast.success('Posted to the Open Forum');
      onPosted();
    } catch (err) {
      console.error('Forum post failed:', err);
      toast.error(err instanceof ForumFullError
        ? `You have ${MAX_FORUM_POSTS} posts, the most allowed. Remove an old one first.`
        : 'Could not post your photo. Please try again.');
      setBusy(false);
    }
  };

  return (
    <motion.div
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={{ type: 'spring', damping: 28, stiffness: 300 }}
      role="dialog"
      aria-label="Post to the Open Forum"
      className="absolute bottom-0 left-0 right-0 z-40 bg-white rounded-t-[2rem] p-4 pt-3 border-t border-warm-gray/60 shadow-[0_-20px_50px_rgba(0,0,0,0.25)] text-rich-black"
    >
      <div className="flex justify-between items-center mb-2">
        <h3 className="text-xs font-black uppercase tracking-wider">Post to the Open Forum</h3>
        <button onClick={onClose} aria-label="Close" className="p-1.5 -mr-1.5 text-rich-black/40 hover:text-rich-black cursor-pointer"><X size={16} /></button>
      </div>

      {!photo ? (
        <div className="space-y-2">
          <label className={ROW}>
            <span className={ICON}><Camera size={17} /></span>
            <span>
              <span className="block text-xs font-bold">Take a photo</span>
              <span className="block text-[10px] text-rich-black/50">Opens your camera</span>
            </span>
            <input type="file" accept="image/*" capture="environment" onChange={pick} disabled={busy} className="sr-only" />
          </label>
          <label className={ROW}>
            <span className={ICON}><Upload size={17} /></span>
            <span>
              <span className="block text-xs font-bold">Upload from device</span>
              <span className="block text-[10px] text-rich-black/50">Pick a photo from your phone</span>
            </span>
            <input type="file" accept="image/*" onChange={pick} disabled={busy} className="sr-only" />
          </label>
          {busy && <p className="text-[11px] text-rich-black/50">Preparing your photo…</p>}
        </div>
      ) : (
        <>
          <div className="flex gap-3">
            <img src={photo} alt="Your photo" className="w-20 h-24 rounded-xl object-cover border border-warm-gray shrink-0" />
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value.slice(0, CAPTION_MAX_LENGTH))}
              placeholder="Say something about it (optional)"
              aria-label="Words to go with your photo"
              className="flex-1 min-w-0 resize-none bg-primary-bg/70 focus:bg-white border border-warm-gray/60 focus:border-accent-gold rounded-2xl px-3 py-2 text-xs focus:outline-none"
            />
          </div>
          <p className="mt-2 text-[10px] text-rich-black/50">Everyone can see this with your name. Leave out clients' faces, addresses and phone numbers.</p>
          <div className="flex items-center justify-between mt-2">
            <button onClick={() => setPhoto('')} disabled={busy} className="text-[11px] font-bold text-rich-black/60 py-2 cursor-pointer">Change photo</button>
            <button onClick={post} disabled={busy} className="px-5 py-2 rounded-full bg-accent-gold text-white text-xs font-bold disabled:opacity-50 cursor-pointer">
              {busy ? 'Posting…' : 'Post'}
            </button>
          </div>
        </>
      )}
    </motion.div>
  );
}
