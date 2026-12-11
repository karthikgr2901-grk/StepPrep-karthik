import { apiClient, unwrap } from './client';

export const syllabusApi = {
  getSubjectGraph: (subjectId) => apiClient.get(`/subjects/${subjectId}/graph`).then(unwrap),
  listTopics: (params = {}) => apiClient.get('/topics', { params }).then(unwrap),
  createUnit: (payload) => apiClient.post('/units', payload).then(unwrap),
  updateUnit: (id, payload) => apiClient.patch(`/units/${id}`, payload).then(unwrap),
  deleteUnit: (id) => apiClient.delete(`/units/${id}`).then(unwrap),
  createTopic: (payload) => apiClient.post('/topics', payload).then(unwrap),
  updateTopic: (id, payload) => apiClient.patch(`/topics/${id}`, payload).then(unwrap),
  deleteTopic: (id) => apiClient.delete(`/topics/${id}`).then(unwrap),
  bulkStatus: (payload) => apiClient.patch('/topics/bulk-status', payload).then(unwrap),
  updatePrerequisites: (topicId, prerequisites) =>
    apiClient.put(`/topics/${topicId}/prerequisites`, { prerequisites }).then(unwrap),
  parseSyllabus: ({ text, file }) => {
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      return apiClient
        .post('/syllabus/parse', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
        .then(unwrap);
    }
    return apiClient.post('/syllabus/parse', { text }).then(unwrap);
  },
  confirmSyllabus: (payload) => apiClient.post('/syllabus/confirm', payload).then(unwrap),
};
