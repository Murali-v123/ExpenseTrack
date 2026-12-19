import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

let serverUnavailable = false;
if (typeof window !== 'undefined') {
  window.addEventListener('server-health-change', (e) => {
    serverUnavailable = e.detail?.status === 'unavailable';
  });
}

function getCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return null;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : null;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

const MUTATING_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const FINANCIAL_PREFIXES = ['/expenses', '/income', '/savings', '/budget', '/recurring', '/export/restore'];

// Request interceptor: attach CSRF headers and block blind financial mutations while service is unavailable
api.interceptors.request.use(
  (config) => {
    const method = (config.method || 'get').toLowerCase();
    const url = config.url || '';
    if (
      serverUnavailable &&
      MUTATING_METHODS.has(method) &&
      FINANCIAL_PREFIXES.some((prefix) => url.startsWith(prefix))
    ) {
      return Promise.reject(
        new Error('Service is currently unavailable. Financial changes are paused until connection is restored.')
      );
    }

    config.headers['X-Requested-With'] = 'XMLHttpRequest';
    const xsrfToken = getCookie('XSRF-TOKEN');
    if (xsrfToken) {
      config.headers['X-XSRF-TOKEN'] = xsrfToken;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: bounded exponential backoff on 502/503/504 without leaking infra details
api.interceptors.response.use(
  (response) => {
    if (typeof window !== 'undefined' && serverUnavailable) {
      serverUnavailable = false;
      window.dispatchEvent(new CustomEvent('server-health-change', { detail: { status: 'up' } }));
    }
    return response;
  },
  async (error) => {
    const config = error.config;
    const status = error.response?.status;
    const isTransient = !error.response || status === 502 || status === 503 || status === 504;

    if (isTransient && config && (config._retryCount || 0) < 2) {
      config._retryCount = (config._retryCount || 0) + 1;
      const delayMs = 1000 * Math.pow(2, config._retryCount - 1); // 1s, 2s
      window.dispatchEvent(new CustomEvent('server-health-change', { detail: { status: 'reconnecting' } }));
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      try {
        const res = await api(config);
        window.dispatchEvent(new CustomEvent('server-health-change', { detail: { status: 'up' } }));
        return res;
      } catch (retryErr) {
        if (config._retryCount >= 2) {
          window.dispatchEvent(new CustomEvent('server-health-change', { detail: { status: 'unavailable' } }));
        }
        error = retryErr;
      }
    }

    const message =
      error.response?.data?.message ||
      error.message ||
      'An unexpected error occurred. Please try again.';

    if (error.response?.status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('expensetrack_user');
      window.dispatchEvent(new CustomEvent('auth:session-expired'));
    }

    return Promise.reject(new Error(message));
  }
);

export default api;
