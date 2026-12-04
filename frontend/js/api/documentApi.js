import { apiRequest, uploadWithProgress } from './client.js';
import { API_BASE_URL } from '../config/constants.js';
import { getToken } from '../utils/storage.js';

export const documentApi = {
  list: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, v);
    });
    const qs = query.toString();
    return apiRequest(`/documents${qs ? `?${qs}` : ''}`);
  },
  get: (id) => apiRequest(`/documents/${id}`),
  upload: (formData, onProgress) => uploadWithProgress('/documents/upload', formData, onProgress),
  update: (id, data) => apiRequest(`/documents/${id}`, { method: 'PATCH', body: data }),
  remove: (id) => apiRequest(`/documents/${id}`, { method: 'DELETE' }),
  getPreviewUrl: (id) => `${API_BASE_URL}/documents/${id}/file?token=${encodeURIComponent(getToken() || '')}`,
  getDownloadUrl: (id) => `${API_BASE_URL}/documents/${id}/file?download=1&token=${encodeURIComponent(getToken() || '')}`
};
