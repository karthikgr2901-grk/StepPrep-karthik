import { apiClient, unwrap } from './client';

export const flashcardsApi = {
  list: (params = {}) => apiClient.get('/flashcards', { params }).then(unwrap),
  create: (payload) => apiClient.post('/flashcards', payload).then(unwrap),
  update: (id, payload) => apiClient.patch(`/flashcards/${id}`, payload).then(unwrap),
  review: (id, quality) => apiClient.post(`/flashcards/${id}/review`, { quality }).then(unwrap),
  remove: (id) => apiClient.delete(`/flashcards/${id}`).then(unwrap),
};
