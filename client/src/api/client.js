import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise = null;

// Free hosting puts the API to sleep: the first request can take 30-60 s or fail with 502/503/504.
// Idempotent GETs are retried ONLY for a network error, 502, 503 or 504, at most 6 times (2, 4, 8, 15, 20, 30 s) and for at
// most ~90 s in total. The UI is told (with the attempt number) so it can say "Waking up the server... attempt 2 of 6".
// Anything else (401, 403, 404, 413, 415, 500, a cancelled request) is never retried and never swallowed.
export const COLD_RETRY_DELAYS = import.meta.env.MODE === 'test' ? [] : [2000, 4000, 8000, 15000, 20000, 30000];
export const COLD_RETRY_BUDGET_MS = 90000;
const wakers = new Set();
const emitWake = (waking, attempt = 0) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sp:api-waking', { detail: { waking, attempt, max: COLD_RETRY_DELAYS.length } }));
  }
};
export const isColdStartError = (error) => {
  if (error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError') return false;
  const status = error.response?.status;
  return !error.response ? true : status === 502 || status === 503 || status === 504;
};
const sleepAbortable = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(Object.assign(new Error('canceled'), { code: 'ERR_CANCELED' }));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(Object.assign(new Error('canceled'), { code: 'ERR_CANCELED' }));
      },
      { once: true }
    );
    return undefined;
  });

apiClient.interceptors.response.use(
  (response) => {
    if (response.config?._wakeId) {
      wakers.delete(response.config._wakeId);
      if (!wakers.size) emitWake(false);
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const reqUrl = originalRequest?.url || '';

    if (originalRequest && (originalRequest.method || 'get').toLowerCase() === 'get' && !originalRequest._noColdRetry && isColdStartError(error)) {
      const attempt = originalRequest._coldTry || 0;
      originalRequest._coldStart = originalRequest._coldStart || Date.now();
      originalRequest._wakeId = originalRequest._wakeId || `w${Math.random().toString(36).slice(2)}`;
      const delay = COLD_RETRY_DELAYS[attempt];
      const withinBudget = delay !== undefined && Date.now() - originalRequest._coldStart + delay <= COLD_RETRY_BUDGET_MS;
      if (withinBudget) {
        originalRequest._coldTry = attempt + 1;
        wakers.add(originalRequest._wakeId);
        emitWake(true, attempt + 1);
        try {
          await sleepAbortable(delay, originalRequest.signal);
          return await apiClient(originalRequest);
        } catch (retryError) {
          // Whatever ended the retries (cancel, final failure), the banner must not stay up.
          if (retryError?.code === 'ERR_CANCELED' || !isColdStartError(retryError) || (originalRequest._coldTry || 0) >= COLD_RETRY_DELAYS.length) {
            wakers.delete(originalRequest._wakeId);
            if (!wakers.size) emitWake(false);
          }
          throw retryError;
        }
      }
      wakers.delete(originalRequest._wakeId);
      if (!wakers.size) emitWake(false);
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
