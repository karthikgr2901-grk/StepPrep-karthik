import { apiClient, unwrap } from './client';

export const testsApi = {
  list: (params = {}) => apiClient.get('/tests', { params }).then(unwrap),
  create: (payload) => apiClient.post('/tests', payload).then(unwrap),
  update: (id, payload) => apiClient.patch(`/tests/${id}`, payload).then(unwrap),
  remove: (id) => apiClient.delete(`/tests/${id}`).then(unwrap),
  listQuestions: (params = {}) => apiClient.get('/questions', { params }).then(unwrap),
  createQuestion: (payload) => apiClient.post('/questions', payload).then(unwrap),
  updateQuestion: (id, payload) => apiClient.patch(`/questions/${id}`, payload).then(unwrap),
  removeQuestion: (id) => apiClient.delete(`/questions/${id}`).then(unwrap),
};
