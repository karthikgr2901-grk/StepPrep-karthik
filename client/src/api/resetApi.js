import { apiClient, unwrap } from './client';

export const resetApi = {
  preview: (params) => apiClient.get('/reset/preview', { params }).then(unwrap),
  backup: (params) => apiClient.get('/reset/backup', { params }).then(unwrap),
  apply: (body) => apiClient.post('/reset', body).then(unwrap),
  undo: (batchId) => apiClient.post('/reset/undo', { batchId }).then(unwrap),
};
