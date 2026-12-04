import { apiRequest } from './client.js';

export const quizApi = {
  list: (params = {}) => {
    const query = new URLSearchParams(params);
    const qs = query.toString();
    return apiRequest(`/quizzes${qs ? `?${qs}` : ''}`);
  },
  get: (id) => apiRequest(`/quizzes/${id}`),
  generate: (data) => apiRequest('/quizzes/generate', { method: 'POST', body: data }),
  submitAttempt: (id, data) => apiRequest(`/quizzes/${id}/attempts`, { method: 'POST', body: data }),
  listAttempts: (id = null) => apiRequest(id ? `/quizzes/${id}/attempts` : '/quizzes/attempts/history'),
  remove: (id) => apiRequest(`/quizzes/${id}`, { method: 'DELETE' })
};
