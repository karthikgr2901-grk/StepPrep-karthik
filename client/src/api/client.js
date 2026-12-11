import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshPromise = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const reqUrl = originalRequest?.url || '';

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
