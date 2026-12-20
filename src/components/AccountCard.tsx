import { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** One of the cards laptops use to move around from Home. */
export default function AccountCard({ icon, title, text, badge, to, onClick, danger = false }: {
  icon: ReactNode;
  title: string;
  text: string;
  badge?: ReactNode;
  to?: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  const className = `bg-white border border-warm-gray rounded-2xl p-5 lg:p-6 laptop-short:p-4 text-left flex flex-col w-full transition-all cursor-pointer hover:shadow-lg ${danger ? 'hover:border-red-300' : 'hover:border-accent-gold'}`;
  const content = (
    <>
      <span className="flex items-center justify-between mb-4 laptop-short:mb-2">
        <span className={`w-10 h-10 laptop-short:w-8 laptop-short:h-8 rounded-xl border bg-primary-bg flex items-center justify-center shrink-0 ${danger ? 'text-red-700 border-red-200' : 'text-[#7d6744] border-warm-gray'}`}>{icon}</span>
        {badge}
      </span>
      <span className={`block text-lg laptop-short:text-base font-medium tracking-tight ${danger ? 'text-red-700' : ''}`}>{title}</span>
      <span className="block text-sm text-rich-black/65">{text}</span>
    </>
  );
  return to
    ? <Link to={to} className={className}>{content}</Link>
    : <button onClick={onClick} className={className}>{content}</button>;
}
