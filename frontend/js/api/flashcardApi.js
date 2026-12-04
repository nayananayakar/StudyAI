import { apiRequest } from './client.js';

export const flashcardApi = {
  list: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, v);
    });
    const qs = query.toString();
    return apiRequest(`/flashcards${qs ? `?${qs}` : ''}`);
  },
  create: (data) => apiRequest('/flashcards', { method: 'POST', body: data }),
  generate: (data) => apiRequest('/flashcards/generate', { method: 'POST', body: data }),
  review: (id, rating) => apiRequest(`/flashcards/${id}/review`, { method: 'PATCH', body: { rating } }),
  remove: (id) => apiRequest(`/flashcards/${id}`, { method: 'DELETE' })
};
