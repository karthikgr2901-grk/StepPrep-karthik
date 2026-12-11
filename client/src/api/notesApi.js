import { apiClient, unwrap } from './client';

export const notesApi = {
  list: (params = {}) => apiClient.get('/notes', { params }).then(unwrap),
  get: (id) => apiClient.get(`/notes/${id}`).then(unwrap),
  create: (payload) => apiClient.post('/notes', payload).then(unwrap),
  update: (id, payload) => apiClient.patch(`/notes/${id}`, payload).then(unwrap),
  remove: (id) => apiClient.delete(`/notes/${id}`).then(unwrap),
  uploadAttachment: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient
      .post(`/notes/${id}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then(unwrap);
  },
};
