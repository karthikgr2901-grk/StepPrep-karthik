import { apiClient, unwrap } from './client';

export const authApi = {
  register: (payload) => apiClient.post('/auth/register', payload).then(unwrap),
  login: (payload) => apiClient.post('/auth/login', payload).then(unwrap),
  logout: () => apiClient.post('/auth/logout').then(unwrap),
  me: () => apiClient.get('/auth/me').then(unwrap),
  changePassword: (payload) => apiClient.patch('/auth/password', payload).then(unwrap),
  deleteAccount: (payload) => apiClient.delete('/auth/account', { data: payload }).then(unwrap),
  updateProfile: (payload) => apiClient.patch('/users/me', payload).then(unwrap),
  exportData: () => apiClient.get('/users/me/export').then(unwrap),
};
