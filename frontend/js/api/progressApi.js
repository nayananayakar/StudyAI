import { apiRequest } from './client.js';

export const progressApi = {
  getAnalytics: () => apiRequest('/progress')
};
