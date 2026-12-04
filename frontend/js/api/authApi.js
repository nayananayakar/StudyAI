import { apiRequest } from './client.js';

export const authApi = {
  register: (data) => apiRequest('/auth/register', { method: 'POST', body: data, skipAuthRedirect: true }),
  login: (data) => apiRequest('/auth/login', { method: 'POST', body: data, skipAuthRedirect: true }),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }),
  getMe: () => apiRequest('/auth/me'),
  updateProfile: (data) => apiRequest('/auth/profile', { method: 'PATCH', body: data }),
  changePassword: (data) => apiRequest('/auth/password', { method: 'PATCH', body: data })
};
