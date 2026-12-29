import { Link } from 'react-router-dom';
import { LayoutDashboard, Pen } from 'lucide-react';
import { UserProfile } from '../types';


import { useDeviceType } from '../hooks/useDeviceType';

interface NavbarProps {
  user: UserProfile | null;
}

export default function Navbar({ user }: NavbarProps) {
  const { isPhone, isTablet, isLaptop } = useDeviceType();
  const dashboardPath = user?.role === 'tasker' ? '/provider-dashboard' : '/dashboard';

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 bg-primary-bg/80 backdrop-blur-md border-b border-warm-gray items-center ${
      isPhone ? 'flex justify-between px-4 py-3' : 'grid grid-cols-3 px-6 py-4'
    }`}>
      <div className="flex items-center">
        {/* The pen above "Premium" in gold script, right at the edge of the screen: the negative
            margin cancels the bar's own side padding. One link to the premium page. */}
        <Link
          to="/premium"
          className={`${isPhone ? '-ml-4' : '-ml-6'} flex flex-col items-start pr-2 py-0.5 rounded-r-lg hover:bg-warm-gray/10 transition-colors text-accent-gold`}
          aria-label="task-molly premium"
        >
          <Pen size={isPhone ? 20 : 22} className="transform rotate-[-15deg] shrink-0 ml-1.5" />
          <span className={`premium-script block pl-[0.15em] ${isPhone ? 'text-[24px]' : 'text-[28px]'} leading-tight`}>
            Premium
          </span>
        </Link>
      </div>

      <div className="flex justify-center">
        <Link to="/" className="flex items-baseline group" aria-label="task-molly home">
          <span className={`text-rich-black font-semibold tracking-tight transition-all ${
            isPhone ? 'text-xl' : 'text-2xl'
          }`}>task-</span>
          <span className={`text-accent-gold font-light tracking-tight transition-all ${
            isPhone ? 'text-xl' : 'text-2xl'
          }`}>molly</span>
        </Link>
      </div>

      <div className="flex justify-end items-center gap-4">
        {user ? (
          <Link 
            to={dashboardPath} 
            className="flex items-center gap-2 p-2 text-rich-black hover:text-accent-gold transition-colors"
            title="Dashboard"
          >
            <LayoutDashboard size={24} />
            <span className="hidden md:block text-sm font-medium">Dashboard</span>
          </Link>
        ) : (
          <div className="flex flex-col gap-1 items-end">
            <Link 
              to="/auth?role=client" 
              className="px-4 py-1.5 bg-accent-gold hover:bg-accent-gold/90 text-white font-bold text-[10px] uppercase tracking-widest rounded-full transition-all text-center w-24 shadow-sm shadow-accent-gold/10 hover:shadow-md hover:shadow-accent-gold/20"
              title="Client Login"
            >
              Client
            </Link>
            <Link 
              to="/auth?role=tasker" 
              className="px-4 py-1.5 bg-accent-gold hover:bg-accent-gold/90 text-white font-bold text-[10px] uppercase tracking-widest rounded-full transition-all text-center w-24 shadow-sm shadow-accent-gold/10 hover:shadow-md hover:shadow-accent-gold/20"
              title="Provider Login"
            >
              Provider
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
}
