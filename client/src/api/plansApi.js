import { apiClient, unwrap } from './client';

export const plansApi = {
  getActive: () => apiClient.get('/plans/active').then(unwrap),
  generate: (payload = {}) => apiClient.post('/plans/generate', payload).then(unwrap),
  reschedule: (payload = {}) => apiClient.post('/plans/reschedule', payload).then(unwrap),
  getAtRisk: () => apiClient.get('/plans/at-risk').then(unwrap),
  listSessions: (params = {}) => apiClient.get('/sessions', { params }).then(unwrap),
  patchSession: (id, payload) => apiClient.patch(`/sessions/${id}`, payload).then(unwrap),
  completeSession: (id, payload) => apiClient.post(`/sessions/${id}/complete`, payload).then(unwrap),
};
