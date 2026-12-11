import { apiClient, unwrap } from './client';

export const examsApi = {
  list: (params = {}) => apiClient.get('/exams', { params }).then(unwrap),
  get: (id) => apiClient.get(`/exams/${id}`).then(unwrap),
  create: (payload) => apiClient.post('/exams', payload).then(unwrap),
  update: (id, payload) => apiClient.patch(`/exams/${id}`, payload).then(unwrap),
  remove: (id) => apiClient.delete(`/exams/${id}`).then(unwrap),
};
