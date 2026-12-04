import { apiRequest } from './client.js';
import { API_BASE_URL } from '../config/constants.js';
import { getToken } from '../utils/storage.js';

export const materialApi = {
  list: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, v);
    });
    const qs = query.toString();
    return apiRequest(`/materials${qs ? `?${qs}` : ''}`);
  },
  get: (id) => apiRequest(`/materials/${id}`),
  update: (id, data) => apiRequest(`/materials/${id}`, { method: 'PATCH', body: data }),
  remove: (id) => apiRequest(`/materials/${id}`, { method: 'DELETE' }),
  getPdfUrl: (id) => `${API_BASE_URL}/materials/${id}/pdf?token=${encodeURIComponent(getToken() || '')}`
};
