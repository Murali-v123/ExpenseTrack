import { useState, useEffect, useCallback } from 'react';

/**
 * P12 — useServerHealth
 *
 * Polls /api/health on mount.  Returns:
 *   { status: 'up' | 'waking' | 'down', retry }
 *
 * Also listens to the 'server-waking-up' CustomEvent dispatched by api.js
 * so the banner reflects Render cold-start retries in real time.
 */
export function useServerHealth() {
  const [status, setStatus] = useState('up'); // optimistic default

  const check = useCallback(async () => {
    try {
      const res = await fetch('/api/health', {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        signal: AbortSignal.timeout(8000),
      });
      setStatus(res.ok ? 'up' : 'down');
    } catch {
      setStatus('down');
    }
  }, []);

  useEffect(() => {
    // Initial probe
    check();

    // Listen to Render cold-start events from api.js retry logic
    const onWaking = (e) => {
      setStatus(e.detail?.waking ? 'waking' : 'up');
    };
    window.addEventListener('server-waking-up', onWaking);
    return () => window.removeEventListener('server-waking-up', onWaking);
  }, [check]);

  return { status, retry: check };
}
