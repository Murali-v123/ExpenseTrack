import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  CreditCard,
  PiggyBank,
  TrendingUp,
  BarChart3,
  MoreHorizontal,
  CalendarDays,
  Repeat2,
  Search,
  Download,
  Tag,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

// Primary bottom nav (5 items)
const PRIMARY_NAV = [
  { name: 'Dashboard', path: '/', icon: LayoutDashboard },
  { name: 'Expenses', path: '/expenses', icon: CreditCard },
  { name: 'Savings', path: '/savings', icon: PiggyBank },
  { name: 'Income', path: '/income', icon: TrendingUp },
  { name: 'Analytics', path: '/analytics', icon: BarChart3 },
];

// Extra pages accessible via "More"
const MORE_NAV = [
  { name: 'Calendar', path: '/calendar', icon: CalendarDays },
  { name: 'Recurring', path: '/recurring', icon: Repeat2 },
  { name: 'Search', path: '/search', icon: Search },
  { name: 'Categories', path: '/categories', icon: Tag },
  { name: 'Export', path: '/export', icon: Download },
  { name: 'Settings', path: '/settings', icon: Settings },
];

export const MobileHeader = () => {
  const { user } = useAuth();

  return (
    <header className="md:hidden flex items-center justify-between px-4 h-14 bg-[var(--color-surface-nav)] border-b border-[var(--color-border-subtle)] sticky top-0 z-30">
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-md bg-[var(--color-surface-card)] border border-[var(--color-border-card)] flex items-center justify-center p-1">
          <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
            <path d="M4 17L11 6H15L8 17H4Z" fill="var(--color-primary)" />
            <path d="M10 18L17 7H21L14 18H10Z" fill="var(--color-primary)" fillOpacity="0.7" />
          </svg>
        </div>
        <span className="font-bold text-xs uppercase tracking-wider text-white">
          Expense<span className="text-[var(--color-primary)]">Track</span>
        </span>
      </div>

      <NavLink
        to="/settings"
        className="w-7 h-7 rounded-md bg-[var(--color-primary)]/20 border border-[var(--color-primary)]/40 flex items-center justify-center text-[var(--color-primary)] font-bold text-xs active:scale-95 transition-transform"
      >
        {user?.name ? user.name.charAt(0).toUpperCase() : 'U'}
      </NavLink>
    </header>
  );
};

export const MobileBottomNav = () => {
  const [moreOpen, setMoreOpen] = useState(false);
  const location = useLocation();
  const sheetRef = useRef(null);

  // Close "more" sheet when route changes
  useEffect(() => {
    setMoreOpen(false);
  }, [location.pathname]);

  // Check if current path is in "more" list
  const isMoreActive = MORE_NAV.some((item) => location.pathname === item.path);

  return (
    <>
      {/* More Sheet Overlay */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/60"
          onClick={() => setMoreOpen(false)}
        />
      )}

      {/* More Sheet */}
      <div
        ref={sheetRef}
        className={`md:hidden fixed bottom-14 left-0 right-0 z-40 bg-[var(--color-surface-nav)] border-t border-[var(--color-border-subtle)] transition-transform duration-200 ease-out ${
          moreOpen ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--color-border-subtle)]">
          <span className="text-[11px] font-semibold text-[var(--color-text-muted)] uppercase tracking-wider">Extended Tools</span>
          <button
            onClick={() => setMoreOpen(false)}
            className="p-1 text-[var(--color-text-muted)] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 p-3">
          {MORE_NAV.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.path;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                className={`flex flex-col items-center justify-center p-3 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--color-surface-card)] text-white border border-[var(--color-primary)]/40'
                    : 'text-[var(--color-text-muted)] hover:text-white bg-[var(--color-surface-subtle)] border border-[var(--color-border-subtle)]'
                }`}
              >
                <Icon className={`w-4 h-4 mb-1.5 ${active ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'}`} />
                <span className="text-[11px]">{item.name}</span>
              </NavLink>
            );
          })}
        </div>
      </div>

      {/* Bottom Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-14 bg-[var(--color-surface-nav)] border-t border-[var(--color-border-subtle)] z-30 flex items-center justify-around px-1">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-medium transition-colors ${
                  isActive ? 'text-white' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-muted)]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={`w-4 h-4 mb-0.5 ${
                      isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-subtle)]'
                    }`}
                  />
                  <span>{item.name}</span>
                  {isActive && <span className="w-1 h-1 rounded-full bg-[var(--color-primary)] mt-0.5" />}
                </>
              )}
            </NavLink>
          );
        })}

        {/* More Button */}
        <button
          onClick={() => setMoreOpen(!moreOpen)}
          className={`flex flex-col items-center justify-center flex-1 h-full py-1 text-[10px] font-medium transition-colors ${
            isMoreActive || moreOpen ? 'text-white' : 'text-[var(--color-text-muted)] hover:text-[var(--color-text-muted)]'
          }`}
        >
          <MoreHorizontal
            className={`w-4 h-4 mb-0.5 ${
              isMoreActive || moreOpen ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-subtle)]'
            }`}
          />
          <span>More</span>
          {isMoreActive && <span className="w-1 h-1 rounded-full bg-[var(--color-primary)] mt-0.5" />}
        </button>
      </nav>
    </>
  );
};
