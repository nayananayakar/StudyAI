import { apiRequest } from './client.js';

export const aiApi = {
  getStatus: () => apiRequest('/ai/status'),
  generate: (data) => apiRequest('/ai/generate', { method: 'POST', body: data })
};
