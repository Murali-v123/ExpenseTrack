import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  CreditCard,
  PiggyBank,
  TrendingUp,
  BarChart3,
  Settings,
  LogOut,
  User,
  CalendarDays,
  Repeat2,
  Search,
  Download,
  Tag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navGroups = [
  {
    label: 'Overview',
    items: [
      { name: 'Dashboard', path: '/', icon: LayoutDashboard },
      { name: 'Expenses', path: '/expenses', icon: CreditCard },
      { name: 'Savings', path: '/savings', icon: PiggyBank },
      { name: 'Income', path: '/income', icon: TrendingUp },
      { name: 'Analytics', path: '/analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Tools & Records',
    items: [
      { name: 'Calendar', path: '/calendar', icon: CalendarDays },
      { name: 'Recurring', path: '/recurring', icon: Repeat2 },
      { name: 'Search', path: '/search', icon: Search },
      { name: 'Categories', path: '/categories', icon: Tag },
      { name: 'Export Data', path: '/export', icon: Download },
    ],
  },
  {
    label: 'Preferences',
    items: [
      { name: 'Settings', path: '/settings', icon: Settings },
    ],
  },
];

const Sidebar = () => {
  const { user, logout } = useAuth();

  return (
    <aside className="hidden md:flex flex-col w-64 bg-[var(--color-surface-nav)] border-r border-[var(--color-border-subtle)] select-none h-screen sticky top-0 z-20">
      {/* Brand Header */}
      <div className="h-16 flex items-center px-5 border-b border-[var(--color-border-subtle)] flex-shrink-0">
        <div className="flex items-center gap-3">
          {/* Geometric Custom Brand Glyph */}
          <div className="w-8 h-8 rounded-lg bg-[var(--color-surface-card)] border border-[var(--color-border-card)] flex items-center justify-center p-1.5 shadow-sm">
            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
              <path d="M4 17L11 6H15L8 17H4Z" fill="var(--color-primary)" />
              <path d="M10 18L17 7H21L14 18H10Z" fill="var(--color-primary)" fillOpacity="0.7" />
              <circle cx="19" cy="5" r="1.5" fill="var(--color-primary)" />
            </svg>
          </div>
          <div>
            <h1 className="font-bold text-sm tracking-wide text-white uppercase flex items-center gap-1">
              Expense<span className="text-[var(--color-primary)]">Track</span>
            </h1>
            <p className="text-[10px] text-[var(--color-text-muted)] font-medium tracking-wider">
              Financial Management
            </p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-2 text-[10px] font-semibold text-[var(--color-text-subtle)] uppercase tracking-wider">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[var(--color-surface-card)] text-white border-l-2 border-[var(--color-primary)]'
                          : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-card)]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={`w-4 h-4 flex-shrink-0 ${
                            isActive ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-subtle)]'
                          }`}
                        />
                        <span>{item.name}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User Info & Logout Footer */}
      <div className="p-3 border-t border-[var(--color-border-subtle)] flex-shrink-0 bg-[var(--color-surface-footer)]">
        <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--color-surface-subtle)] border border-[var(--color-border-subtle)] mb-2">
          <div className="w-7 h-7 rounded-md bg-[var(--color-primary)]/20 border border-[var(--color-primary)]/40 flex items-center justify-center text-[var(--color-primary)] font-bold text-xs flex-shrink-0">
            {user?.name ? user.name.charAt(0).toUpperCase() : <User className="w-3.5 h-3.5" />}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-[var(--color-text)] truncate">{user?.name || 'User'}</p>
            <p className="text-[10px] text-[var(--color-text-muted)] truncate">{user?.email}</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-expense)] hover:bg-[var(--color-expense)]/10 transition-colors border border-transparent cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
