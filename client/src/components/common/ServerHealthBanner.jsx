import React from 'react';
import { useServerHealth } from '../../hooks/useServerHealth';

/**
 * P12 — ServerHealthBanner
 *
 * Renders a dismissible top banner while the backend is waking from a
 * Render cold-start or is unreachable.  Hidden when the server is healthy.
 *
 * Accessibility: role="status" + aria-live="polite" so screen readers
 * announce the message without interrupting the user.
 */
export default function ServerHealthBanner() {
  const { status, retry } = useServerHealth();

  if (status === 'up') return null;

  const isWaking = status === 'waking';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 inset-x-0 z-50 flex items-center justify-between gap-3 px-4 py-2 text-sm font-medium"
      style={{
        background: isWaking ? '#78350f' : '#7f1d1d',
        color: '#fef3c7',
        borderBottom: '1px solid rgba(255,255,255,0.1)',
      }}
    >
      <span className="flex items-center gap-2">
        {isWaking ? (
          <>
            <span
              className="inline-block h-2 w-2 rounded-full animate-pulse"
              style={{ background: '#fbbf24' }}
              aria-hidden="true"
            />
            Server is waking up — this may take 20–30 seconds on Render's free tier…
          </>
        ) : (
          <>
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: 'var(--color-expense-muted)' }}
              aria-hidden="true"
            />
            Server is unreachable. Check your connection.
          </>
        )}
      </span>
      {!isWaking && (
        <button
          onClick={retry}
          className="shrink-0 rounded px-2 py-0.5 text-xs hover:bg-white/10 transition-colors"
          aria-label="Retry server connection"
        >
          Retry
        </button>
      )}
    </div>
  );
}
