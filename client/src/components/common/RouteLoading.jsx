import React from 'react';
import { Loader2 } from 'lucide-react';

const RouteLoading = () => {
  return (
    <div
      role="status"
      aria-label="Loading page content"
      className="flex-1 flex flex-col items-center justify-center min-h-[50vh] p-8"
    >
      <Loader2 className="w-8 h-8 text-[var(--color-primary)] animate-spin mb-3" />
      <span className="text-xs text-[var(--color-text-muted)] tracking-wide uppercase font-medium">Loading ExpenseTrack...</span>
    </div>
  );
};

export default RouteLoading;
