import React from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import { MobileHeader, MobileBottomNav } from './MobileNav';

const AppLayout = () => {
  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] flex flex-col md:flex-row antialiased selection:bg-[var(--color-primary)]/30 selection:text-white">
      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Mobile Top Header */}
      <MobileHeader />

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-20 md:pb-8 overflow-y-auto bg-[var(--color-bg)]">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav />
    </div>
  );
};

export default AppLayout;
