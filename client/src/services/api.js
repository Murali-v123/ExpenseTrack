import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Send HTTP-only cookies with requests
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest', // CSRF protection header
  },
});

// Request interceptor: ensure CSRF header and optional Authorization header
api.interceptors.request.use(
  (config) => {
    config.headers['X-Requested-With'] = 'XMLHttpRequest';
    const token = localStorage.getItem('expensetrack_token');
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: friendly error messages & Render cold-start waking detection (Addendum 11)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config;

    // Handle Render cold starts through retry with backoff (Addendum 11)
    if (
      (!error.response || error.response.status === 502 || error.response.status === 503 || error.response.status === 504) &&
      config &&
      !config._retryCount
    ) {
      config._retryCount = 1;
      // Notify user via event or toast if needed
      window.dispatchEvent(new CustomEvent('server-waking-up', { detail: { waking: true } }));
      await new Promise((resolve) => setTimeout(resolve, 3000));
      try {
        const res = await api(config);
        window.dispatchEvent(new CustomEvent('server-waking-up', { detail: { waking: false } }));
        return res;
      } catch (retryErr) {
        window.dispatchEvent(new CustomEvent('server-waking-up', { detail: { waking: false } }));
      }
    }

    const message =
      error.response?.data?.message ||
      error.message ||
      'An unexpected error occurred. Please try again.';

    // If 401 and not on login page, handle session expiration
    if (error.response?.status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('expensetrack_token');
      localStorage.removeItem('expensetrack_user');
    }

    return Promise.reject(new Error(message));
  }
);

export default api;
