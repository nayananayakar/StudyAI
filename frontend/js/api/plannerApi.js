import { apiRequest } from './client.js';

export const plannerApi = {
  listPlans: () => apiRequest('/planner/plans'),
  createPlan: (data) => apiRequest('/planner/plans', { method: 'POST', body: data }),
  deletePlan: (id) => apiRequest(`/planner/plans/${id}`, { method: 'DELETE' }),
  listTasks: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, v);
    });
    const qs = query.toString();
    return apiRequest(`/planner/tasks${qs ? `?${qs}` : ''}`);
  },
  createTask: (data) => apiRequest('/planner/tasks', { method: 'POST', body: data }),
  updateTask: (taskId, data) => apiRequest(`/planner/tasks/${taskId}`, { method: 'PATCH', body: data }),
  deleteTask: (taskId) => apiRequest(`/planner/tasks/${taskId}`, { method: 'DELETE' })
};
