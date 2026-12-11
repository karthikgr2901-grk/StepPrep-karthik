import { apiClient, unwrap } from './client';

export const analyticsApi = {
  overview: () => apiClient.get('/analytics/overview').then(unwrap),
  scores: () => apiClient.get('/analytics/scores').then(unwrap),
  topics: () => apiClient.get('/analytics/topics').then(unwrap),
  time: () => apiClient.get('/analytics/time').then(unwrap),
  readiness: () => apiClient.get('/analytics/readiness').then(unwrap),
};
