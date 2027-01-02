import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { FORUM_VIDEO_PATH, playerUrl, readForumVideo, thumbnailUrl } from '../lib/forumVideo';

/** Task Molly's video, pinned above the chat until the next one is posted. Shows nothing if there isn't one. */
export default function ForumVideo() {
  const [video, setVideo] = useState<ReturnType<typeof readForumVideo>>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getDoc(doc(db, ...FORUM_VIDEO_PATH))
      .then((snap) => { if (!cancelled) setVideo(readForumVideo(snap.data())); })
      .catch((error) => console.warn('Could not load the Open Forum video:', error));
    return () => { cancelled = true; };
  }, []);

  if (!video) return null;

  return (
    <div data-testid="forum-video" className="mx-3 md:mx-4 mt-3 shrink-0 rounded-2xl border border-warm-gray/60 overflow-hidden bg-white md:w-full md:max-w-md md:self-center">
      {playing ? (
        <iframe
          src={playerUrl(video.youtubeId)}
          title={video.title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="block w-full aspect-video bg-rich-black"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} aria-label={`Play video: ${video.title}`} className="relative block w-full h-32 bg-rich-black cursor-pointer">
          <img src={thumbnailUrl(video.youtubeId)} alt="" className="absolute inset-0 w-full h-full object-cover opacity-90" />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="w-12 h-12 rounded-full bg-white text-rich-black flex items-center justify-center shadow-lg">
              <Play size={20} fill="currentColor" className="ml-0.5" />
            </span>
          </span>
        </button>
      )}
      <div className="px-3 py-2">
        <p className="text-[10px] font-black uppercase tracking-wider text-accent-gold">Task Molly</p>
        <p className="text-xs font-bold text-rich-black leading-snug line-clamp-2">{video.title}</p>
      </div>
    </div>
  );
}
