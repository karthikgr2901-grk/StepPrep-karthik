import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise = null;

// Free hosting puts the API to sleep; the first request can take 30-60 s or fail with 502/503/504.
// Idempotent GETs are retried with backoff and the UI is told so it can show "Waking up the server...".
const RETRY_DELAYS = import.meta.env.MODE === 'test' ? [] : [1500, 3500, 7000, 12000];
let wakeCount = 0;
const emitWake = (waking) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('sp:api-waking', { detail: { waking } }));
};
const isColdStartError = (error) => {
  const status = error.response?.status;
  return !error.response ? error.code !== 'ERR_CANCELED' : status === 502 || status === 503 || status === 504;
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const reqUrl = originalRequest?.url || '';

    if (
      originalRequest &&
      (originalRequest.method || 'get').toLowerCase() === 'get' &&
      isColdStartError(error) &&
      (originalRequest._coldTry || 0) < RETRY_DELAYS.length
    ) {
      const attempt = originalRequest._coldTry || 0;
      originalRequest._coldTry = attempt + 1;
      if (attempt === 0) wakeCount += 1;
      emitWake(true);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS[attempt]));
      try {
        const res = await apiClient(originalRequest);
        wakeCount = Math.max(0, wakeCount - 1);
        if (wakeCount === 0) emitWake(false);
        return res;
      } catch (retryError) {
        if (originalRequest._coldTry >= RETRY_DELAYS.length) {
          wakeCount = Math.max(0, wakeCount - 1);
          if (wakeCount === 0) emitWake(false);
        }
        throw retryError;
      }
    }

    const skipRefresh =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/register') ||
      reqUrl.includes('/auth/refresh');

    if (status === 401 && originalRequest && !originalRequest._retry && !skipRefresh) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = apiClient.post('/auth/refresh').finally(() => {
            refreshPromise = null;
          });
        }
        await refreshPromise;
        return apiClient(originalRequest);
      } catch (refreshError) {
        return Promise.reject(normalizeApiError(refreshError));
      }
    }

    return Promise.reject(normalizeApiError(error));
  }
);

export function normalizeApiError(error) {
  if (error?.isNormalizedApiError) {
    return error;
  }
  const serverErr = error?.response?.data?.error;
  const message =
    serverErr?.message ||
    (error?.code === 'ECONNABORTED'
      ? 'Request timed out. Please try again.'
      : !error?.response
        ? 'Could not reach the server. Check your connection.'
        : 'Something went wrong. Please try again.');

  return {
    isNormalizedApiError: true,
    status: error?.response?.status || 0,
    code: serverErr?.code || 'REQUEST_FAILED',
    message,
    details: serverErr?.details || null,
  };
}

export function unwrap(response) {
  return response.data?.data;
}

let warmed = 0;
/** Silent warm-up: wakes a sleeping API so it is already awake when the student uploads. Never throws, never retries. */
export function warmUpApi(minGapMs = 4 * 60 * 1000) {
  const now = Date.now();
  if (now - warmed < minGapMs) return;
  warmed = now;
  const base = baseURL.replace(/\/$/, '');
  fetch(`${base}/health`, { method: 'GET', credentials: 'omit', cache: 'no-store' }).catch(() => {});
}
