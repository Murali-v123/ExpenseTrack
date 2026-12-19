import React from 'react';
import { useServerHealth } from '../../hooks/useServerHealth';

/**
 * Subtle, non-technical service connection status banner (Phase 6.6).
 * Hidden while healthy ('up') or during initial quick check ('checking').
 */
export default function ServerHealthBanner() {
  const { status, retry } = useServerHealth();

  if (status === 'up' || status === 'checking') return null;

  const isReconnecting = status === 'reconnecting';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 inset-x-0 z-50 flex items-center justify-between gap-3 px-4 py-2 text-xs sm:text-sm font-medium border-b border-white/10"
      style={{
        background: isReconnecting ? 'var(--color-surface-elevated, var(--color-surface-card))' : 'var(--color-danger-bg, var(--color-danger-bg))',
        color: 'var(--color-text)',
      }}
    >
      <span className="flex items-center gap-2">
        <span
          className={`inline-block h-2 w-2 rounded-full ${isReconnecting ? 'animate-pulse' : ''}`}
          style={{
            background: isReconnecting ? 'var(--color-warning)' : 'var(--color-expense-muted)',
          }}
          aria-hidden="true"
        />
        {isReconnecting
          ? 'Connecting to service… Please wait a moment.'
          : 'Service is temporarily unavailable. Check your connection and try again.'}
      </span>
      {!isReconnecting && (
        <button
          type="button"
          onClick={retry}
          className="shrink-0 rounded px-2.5 py-1 text-xs font-semibold bg-white/10 hover:bg-white/20 transition-colors cursor-pointer"
          aria-label="Retry connection"
        >
          Retry
        </button>
      )}
    </div>
  );
}
