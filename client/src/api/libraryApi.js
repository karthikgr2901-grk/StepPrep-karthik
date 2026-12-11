import { apiClient, unwrap } from './client';

export const libraryApi = {
  list: (params = {}) => apiClient.get('/library', { params }).then(unwrap),
  upload: (file, meta = {}, onProgress, signal) => {
    const formData = new FormData();
    Object.entries(meta).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') formData.append(k, v);
    });
    formData.append('file', file);
    return apiClient
      .post('/library/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 0,
        signal,
        onUploadProgress: (e) => {
          if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
        },
      })
      .then(unwrap);
  },
  addLink: (payload) => apiClient.post('/library/link', payload).then(unwrap),
  update: (id, payload) => apiClient.patch(`/library/${id}`, payload).then(unwrap),
  remove: (id) => apiClient.delete(`/library/${id}`).then(unwrap),
  preview: (id) => apiClient.get(`/library/${id}/preview`).then(unwrap),
  fileBlob: (id, { download = false } = {}) =>
    apiClient
      .get(`/library/${id}/file`, { params: download ? { download: 1 } : {}, responseType: 'blob', timeout: 0 })
      .then((res) => res.data),
};
