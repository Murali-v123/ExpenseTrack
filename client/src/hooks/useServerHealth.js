import { useState, useEffect, useCallback, useRef } from 'react';

const MAX_RETRIES = 4;
const BASE_DELAY_MS = 1000;

/**
 * Backend Health & Cold-Start Hook (Phase 6.6)
 * - Never claims 'up' optimistically before receiving a successful /api/health response.
 * - Uses bounded exponential backoff (1s -> 2s -> 4s -> 8s) on 502/503/504 or network errors.
 * - Exposes status: 'checking' | 'up' | 'reconnecting' | 'unavailable'
 */
export function useServerHealth() {
  const [status, setStatus] = useState('checking');
  const retryTimerRef = useRef(null);
  const mountedRef = useRef(true);

  const clearRetryTimer = () => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  };

  const probe = useCallback(async (attempt = 0) => {
    clearRetryTimer();
    try {
      const res = await fetch('/api/health', {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        signal: AbortSignal.timeout(8000),
      });

      if (!mountedRef.current) return;

      if (res.ok) {
        setStatus('up');
        window.dispatchEvent(new CustomEvent('server-health-change', { detail: { status: 'up' } }));
        return;
      }

      const isTransient = res.status === 502 || res.status === 503 || res.status === 504;
      if (isTransient && attempt < MAX_RETRIES) {
        setStatus('reconnecting');
        const delay = BASE_DELAY_MS * Math.pow(2, attempt);
        retryTimerRef.current = setTimeout(() => probe(attempt + 1), delay);
        return;
      }

      setStatus('unavailable');
      window.dispatchEvent(new CustomEvent('server-health-change', { detail: { status: 'unavailable' } }));
    } catch {
      if (!mountedRef.current) return;
      if (attempt < MAX_RETRIES) {
        setStatus('reconnecting');
        const delay = BASE_DELAY_MS * Math.pow(2, attempt);
        retryTimerRef.current = setTimeout(() => probe(attempt + 1), delay);
      } else {
        setStatus('unavailable');
        window.dispatchEvent(new CustomEvent('server-health-change', { detail: { status: 'unavailable' } }));
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    probe(0);

    const onHealthChange = (e) => {
      if (e.detail?.status) {
        setStatus(e.detail.status);
      }
    };
    window.addEventListener('server-health-change', onHealthChange);

    return () => {
      mountedRef.current = false;
      clearRetryTimer();
      window.removeEventListener('server-health-change', onHealthChange);
    };
  }, [probe]);

  return {
    status,
    isUp: status === 'up',
    isUnavailable: status === 'unavailable',
    retry: () => {
      setStatus('reconnecting');
      probe(0);
    },
  };
}
