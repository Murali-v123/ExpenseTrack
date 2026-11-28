import React from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import { MobileHeader, MobileBottomNav } from './MobileNav';

const AppLayout = () => {
  return (
    <div className="min-h-screen bg-[#141414] text-[#f5f5f5] flex flex-col md:flex-row antialiased selection:bg-[#10b981]/30 selection:text-white">
      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Mobile Top Header */}
      <MobileHeader />

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-20 md:pb-8 overflow-y-auto bg-[#141414]">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <MobileBottomNav />
    </div>
  );
};

export default AppLayout;
