import { apiClient, unwrap } from './client';

export const subjectsApi = {
  list: (params = {}) => apiClient.get('/subjects', { params }).then(unwrap),
  get: (id) => apiClient.get(`/subjects/${id}`).then(unwrap),
  create: (payload) => apiClient.post('/subjects', payload).then(unwrap),
  update: (id, payload) => apiClient.patch(`/subjects/${id}`, payload).then(unwrap),
  remove: (id) => apiClient.delete(`/subjects/${id}`).then(unwrap),
};
