import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

/** The way back on laptops and tablets, which have no tab bar. */
export default function BackToHome() {
  return (
    <Link to="/" className="hidden md:inline-flex items-center gap-2 text-sm font-medium text-rich-black/65 hover:text-rich-black transition-colors">
      <ArrowLeft size={16} /> Back to home
    </Link>
  );
}
