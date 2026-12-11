import { apiClient, unwrap } from './client';

export const notificationsApi = {
  list: (params = {}) => apiClient.get('/notifications', { params }).then(unwrap),
  markRead: (id) => apiClient.patch(`/notifications/${id}/read`).then(unwrap),
};
