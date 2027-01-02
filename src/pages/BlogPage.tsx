import { ChevronLeft } from 'lucide-react';
import RandomFeed from '../components/RandomFeed';
import { auth } from '../firebase';
import { useGoBack } from '../lib/useGoBack';

/** Open Forum, opened from the client and provider dashboards: the same chat as the card on the website. */
export default function BlogPage() {
  const goBack = useGoBack(auth.currentUser ? '/dashboard' : '/');
  return (
    <div className="h-[100dvh] w-full max-w-3xl mx-auto bg-white flex flex-col overflow-hidden">
      <header className="shrink-0 flex items-center gap-2 px-3 md:px-4 py-3 border-b border-warm-gray/50">
        <button type="button" onClick={goBack} aria-label="Back" className="p-2 -ml-1 rounded-full text-rich-black/60 hover:text-rich-black cursor-pointer">
          <ChevronLeft size={22} />
        </button>
        <h1 className="text-lg font-black tracking-tight text-rich-black">Open Forum</h1>
      </header>
      <div className="flex-1 min-h-0">
        <RandomFeed />
      </div>
    </div>
  );
}
