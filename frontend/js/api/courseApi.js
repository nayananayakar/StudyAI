import { apiRequest } from './client.js';

export const courseApi = {
  list: () => apiRequest('/courses'),
  getDetail: (id) => apiRequest(`/courses/${id}`),
  create: (data) => apiRequest('/courses', { method: 'POST', body: data }),
  update: (id, data) => apiRequest(`/courses/${id}`, { method: 'PATCH', body: data }),
  remove: (id) => apiRequest(`/courses/${id}`, { method: 'DELETE' }),
  addSubject: (courseId, data) => apiRequest(`/courses/${courseId}/subjects`, { method: 'POST', body: data }),
  updateSubject: (subjectId, data) => apiRequest(`/courses/subjects/${subjectId}`, { method: 'PATCH', body: data }),
  deleteSubject: (subjectId) => apiRequest(`/courses/subjects/${subjectId}`, { method: 'DELETE' }),
  extractSyllabus: (courseId, data) => apiRequest(`/courses/${courseId}/syllabus/extract`, { method: 'POST', body: data }),
  addModule: (courseId, data) => apiRequest(`/courses/${courseId}/modules`, { method: 'POST', body: data }),
  updateModule: (moduleId, data) => apiRequest(`/courses/modules/${moduleId}`, { method: 'PATCH', body: data }),
  deleteModule: (moduleId) => apiRequest(`/courses/modules/${moduleId}`, { method: 'DELETE' }),
  addTopic: (courseId, data) => apiRequest(`/courses/${courseId}/topics`, { method: 'POST', body: data }),
  updateTopic: (topicId, data) => apiRequest(`/courses/topics/${topicId}`, { method: 'PATCH', body: data }),
  deleteTopic: (topicId) => apiRequest(`/courses/topics/${topicId}`, { method: 'DELETE' })
};
