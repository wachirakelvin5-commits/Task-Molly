import { ChevronRight, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import BackToHome from '../components/BackToHome';
import RandomFeed from '../components/RandomFeed';

/** The Open Forum for signed-in clients: the same anonymous posts as the landing page, plus the pros' videos. */
export default function ClientForum() {
  return (
    <div className="h-full max-w-3xl mx-auto px-5 pt-6 pb-4 md:pb-8 flex flex-col gap-4">
      <div>
        <BackToHome />
        <h1 className="md:mt-3 text-[28px] font-medium tracking-tight leading-tight">Open Forum</h1>
        <p className="mt-1 text-sm text-rich-black/65">Ask questions and share tips. Your name is never shown.</p>
      </div>
      <Link to="/blog" className="flex items-center gap-3 bg-white border border-warm-gray hover:border-accent-gold rounded-2xl px-4 h-14 text-sm font-semibold transition-colors shrink-0">
        <Play size={18} className="text-[#7d6744]" />
        <span className="flex-1">Watch videos from pros</span>
        <ChevronRight size={18} className="text-rich-black/40" />
      </Link>
      <div className="flex-1 min-h-[320px] bg-white border border-warm-gray rounded-2xl overflow-hidden">
        <RandomFeed />
      </div>
    </div>
  );
}
